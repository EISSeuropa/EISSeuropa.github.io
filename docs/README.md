# EISS website — documentation index

Maintainer-facing docs for [eiss-europa.com](https://eiss-europa.com)
(Eleventy 3 + Nunjucks, deployed to GitHub Pages). Start with
`architecture.md` for the big picture, then dive into the topic docs.

| Doc | What it covers |
|---|---|
| [repositories-and-workflow.md](repositories-and-workflow.md) | The three EISS repositories (this site, NetSec, workspace-ops), the data contracts between them, where work and documents live, and the tools of local and cloud Claude sessions. Read first when new to the code. |
| [notifications.md](notifications.md) | Where IT alerts (admin@) and day-to-day notifications (arthur.laudrain@) go, for every workflow and Apps Script trigger, and the checklist for a new automation. Mandatory. |
| [architecture.md](architecture.md) | Build pipeline, data sources, sync jobs, CI gates, deploy — the data-flow map. |
| [internal-dashboard.md](internal-dashboard.md) | The internal dashboard's own version number: the semantic versioning rules, how to bump it, and its history from 1.0.0. |
| [admin-guide.md](admin-guide.md) | Operator and handover guide: who holds what access, what runs unattended, and what a successor needs on day one. |
| [design-system.md](design-system.md) | UI components and interaction patterns (the `.njk` partials + their CSS/JS). |
| [a11y-audit-2026-08.md](a11y-audit-2026-08.md) | The August 2026 accessibility audit for #1225: method, the five defect classes found, what the tooling could not check, and what declaring conformance would take. |
| [rgaa-audit-2026-10.md](rgaa-audit-2026-10.md) | The October 2026 RGAA 4.1.2 self-audit behind §8 of the accessibility statement: sample, method, and the result for each of the 106 criteria before and after the fixes. |
| [scoped-release.md](scoped-release.md) | How a surface declares what is finished instead of carrying a page-wide "early access" label: the derived edition scope, the interface switch, and the build gate that keeps the claim honest. |
| [qa-checklist.md](qa-checklist.md) | Release / pre-conference Go/No-Go audit using the repo's own tooling. |
| [qa-audit-2026-06.md](qa-audit-2026-06.md) | The June 2026 site-wide QA audit across seven dimensions: method, the 19 confirmed findings, and what each one turned into. |
| [i18n.md](i18n.md) | Translation model (EN source + FR/DE), the drift checker, the beta ribbon. |
| [search.md](search.md) | Pagefind search: deploy-time index, bio stubs, the NetSec index searched alongside, synonyms, the partial-match fallback, type chips, why local search is "unavailable". |
| [board-bios-setup.md](board-bios-setup.md) | The Form → `board.json` → board page bios pipeline. |
| [indico-programme-integration.md](indico-programme-integration.md) | The live ESSC programme grid from the Indico sync. |
| [indico-api-token.md](indico-api-token.md) | Indico API token setup for the authenticated sync. |
| [conference-pace.md](conference-pace.md) | The daily refresh of the conference's abstracts and registrations from Indico, its bot token, and recording an edition by hand, for the dashboard's comparison with the previous edition. |
| [annual-report.md](annual-report.md) | The annual report drafts at /annual-report-YYYY.html: sections, sources, and where staff write the prose. |
| [new-conference.md](new-conference.md) | Per-year-page rollover procedure for a new ESSC, with the call-for-papers and live-programme page templates in `templates/`. |
| [belvedere-pipeline.md](belvedere-pipeline.md) | How a Belvedere post goes from Ready in the tracker to the site and LinkedIn on the first Tuesday of the month: the Doc layout, the publishing PR and its set-up (#2349). |
| [news-publishing.md](news-publishing.md) | The News surface: the homepage "Latest" section, the `/news` archive, the Atom feed, and how an item gets added. |
| [anniversary-2027.md](anniversary-2027.md) | The #EISS10 anniversary automation: the four workflows, the settings to fill in, regenerating the logos and post cards, and what to switch off in January 2028. |
| [social-campaigns.md](social-campaigns.md) | Social media campaigns on LinkedIn and Bluesky (#EISS10, ESSC 2027): the monthly approval PR, the blocking check, the NetSec reshare, and adding a campaign. |
| [semantic-neighbours.md](semantic-neighbours.md) | Build-time text similarity on paper pages: the model, the inputs, the thresholds, the weekly refresh. |
| [publication-matching.md](publication-matching.md) | Linking ESSC papers to their later-published versions: the matcher, the review queue, the confirm step, the monthly sync. |
| [anthology-corpus-note.md](anthology-corpus-note.md) | The public corpus-description note: scope, sources, the theme vocabulary, co-authorship, coverage, limitations. Drafted for deposit. |
| [corpus-archiving.md](corpus-archiving.md) | Depositing the Anthology outside the repo: the Zenodo concept vs version DOI, where the DOI surfaces, the versioning cadence, HAL. |
| [anthology-machine-readable.md](anthology-machine-readable.md) | What the corpus emits for machines: `.bib`/`.ris` exports and the bulk control, the per-theme Atlas pages and their generated cards in three languages, the Atlas card drawn from the corpus, the per-theme Atom feeds and the committed date ledger behind them, and the seventeen-theme vocabulary published as SKOS. |
| [netsec-directory-integration.md](netsec-directory-integration.md) | Anthology authors ↔ NetSec member directory cross-links (both directions): the two JSON contracts, the name-key join, the sync, per-author addressability. |
| [internship-handbook.md](internship-handbook.md) | For volunteers: first week, claiming a task, the ROR review job in detail, house style, how writing gets published. The operational half of `/internship.html`. |
| [roadmap-2026.md](roadmap-2026.md) | The internal roadmap (autostamped from the CHANGELOG). |
| [branch-protection.md](branch-protection.md) | The `master` rulesets (force-push/deletion/linear + PR gate + four required checks) and the bypass design. |
| [pdf/EISS-website-documentation.pdf](pdf/EISS-website-documentation.pdf) | The documentation pack: a printable A4 overview of architecture, design system, translation, SEO, admin handover and security, for readers who will not open the repository. Source `pdf/documentation.html`, built by `pdf/build.sh`, refreshed on minor and major releases. |

Project-wide conventions (British English, the PR / merge workflow,
release format, milestone tagging, verification habits) live in the
repo-root **`CLAUDE.md`**, not here.
