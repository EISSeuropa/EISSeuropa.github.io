# Adding a new conference year

Step-by-step playbook for publishing a new annual conference page
(`/<year>.html`) and making it visible everywhere else on the site.

This guide walks through exactly what to change. **Total time: about
30–45 minutes for the initial scaffolding, plus whatever programme
content you have ready.**

> **Everything in angle brackets is a placeholder.** `<YEAR>`, `<CITY>`,
> `<VENUE>` and the dates are there to show the shape of each value, not to
> be copied. This runbook deliberately names no edition: it used to work
> through a concrete one, and that example contradicted the parked page for
> the same year in this repository, which is how a wrong venue reaches a data
> file (#1523). The confirmed edition lives in `src/_data/conferences.js` and
> `src/<year>.njk`, and those are the only places it should be read from.

## 1. Add a structured entry to `src/_data/conferences.js`

This drives the "Next conference" card on the homepage and the archive
list on `/past`. The homepage hero swaps automatically
once `startDate` is in the future relative to today.

Prepend a new object to the `conferences` array, newest first:

```js
{
  slug: "<YEAR>",
  year: <YEAR>,
  ordinal: <N>,                  // 10th, 11th … as a number
  startDate: "<YEAR>-MM-DD",        // YYYY-MM-DD, ISO 8601
  endDate: "<YEAR>-MM-DD",
  city: "<CITY>",
  country: "Netherlands",
  venue: {
    en: "<VENUE>",
    fr: "<VENUE, in French>",
    de: "<VENUE, in German>",
  },
  dates: {
    en: "<DD> — <DD> <Month> <YEAR>",
    fr: "<DD> — <DD> <mois> <YEAR>",
    de: "<DD>. — <DD>. <Monat> <YEAR>",
  },
  archiveMeta: {
    en: "<N>th Annual Conference · <DD> — <DD> <Month> <YEAR> · <VENUE>, <CITY>",
    fr: "<N>e conférence annuelle · <DD> — <DD> <mois> <YEAR> · <VENUE>, <CITY>",
    de: "<N>. Jahreskonferenz · <DD>. — <DD>. <Monat> <YEAR> · <VENUE>, <CITY>",
  },
  organisers: {
    en: "Jointly organised by the COST Action NetSec, the European Initiative for Security Studies (EISS), and <VENUE>.",
    fr: "Organisée conjointement par l'Action COST NetSec, l'Initiative européenne pour les études de sécurité (EISS), et <VENUE>.",
    de: "Gemeinsam organisiert von der COST-Aktion NetSec, der Europäischen Initiative für Sicherheitsstudien (EISS) und <VENUE>.",
  },
  monthLabel: { en: "June", fr: "Juin", de: "Juni" },
  dayRange: "23–24",
  yearLine: "<YEAR> · <CITY>",
  heroImage: "/assets/images/<STEM>",  // optional, see below
  displayCity: { en: "<CITY>", fr: "<CITY>", de: "<CITY>" },
  hasOwnPage: true,
},
```

After this lands, the homepage hero and `/past` archive list
update on the next build. No template edits needed.

The homepage hero follows the same entry. Its primary button reads
"Discover ESSC <YEAR>" and links to `/<YEAR>.html` whenever there is a
`next` edition. Between editions (no `next`), the button becomes the
newsletter sign-up and the photo stays on the most recent edition that
has one.

`heroImage` is the path stem of a 16:9 JPEG exported three times, as
`<STEM>-480x270.jpg`, `<STEM>-800x450.jpg` and `<STEM>-1600x900.jpg`
under `src/assets/images/`. Set it to put the host city's photo in the
homepage hero. Leave it out and the hero keeps the previous edition's
photo (`conferences.heroEdition` picks the next edition with a
`heroImage`, else the most recent one).

`film` is optional too, and only matters once the edition is over. Add it
when the conference film exists, as
`{ src: "/assets/video/essc-<YEAR>.mp4", poster: "<poster path>", title: { en, fr, de } }`,
and the homepage film band (`home-film.njk`) moves to it on the next build.
Until then the band keeps showing the most recent edition that has one.

The host-city map (`essc-map.njk`, on `/initiative`) and the homepage's
host-city timeline (`home-map.njk`) read the same list: one entry per host
city, the upcoming edition marked "next". A city that has not hosted before
needs a row in `MAP_POINTS` in `conferences.js` (the formula for its
position is in the comment above), or it is left off both. A returning city
needs nothing.

## 2. Create the per-year page

A conference page has two states, and a new edition starts in the first.

- **Call-for-papers state**, from the announcement until the programme is out. Copy `docs/templates/conference-page-call-state.njk` (and its `.fr` and `.de` siblings) to `src/<YEAR>.njk`. Step 5a below describes it.
- **Programme state**, once Indico holds the programme. Start from `docs/templates/conference-page-programme-state.njk` (and its `.fr` and `.de` siblings): take its registration badge, "Speaking or chairing?" card, programme grid, programme PDF and travel blocks into the page in place of the `cfp.njk` include. `src/2026.njk` is no guide here: since June 2026 it is an archive page on `archive-programme.njk`, and no built page includes `programme-grid.njk` or `speaking-chairing.njk` between editions. [indico-programme-integration.md](indico-programme-integration.md) covers the data behind the grid.

In either state:

- Replace city / venue / partner-logo references in the prose. The
  conference dates are not typed: the front-matter `description` and the
  page should read `conferences.byYear[year].dates.<lang>` from the entry
  above, as `src/2027.njk` does in its `eleventyComputed` block
- Swap the host institution in `homePartners` in `src/_data/site.js` for
  the new one (name in EN / FR / DE, URL, logo). The homepage partner
  strip under the host-city timeline names the next conference's partners.
- Replace the neighbourhoods tile grid with the new city's neighbourhoods
  (or the equivalent travel guidance)
- Update the programme PDF reference (or leave the path empty until
  the programme is finalised, the `<object>` embed degrades gracefully)
- Update the front-matter `metaImage` reference to a new share card
  (see step 3)

## 3. Generate the share card

The upcoming / live edition gets its own card, titled with the full
conference name. The eyebrow (`ESSC <year>`) and subtitle (dates + venue)
identify the edition; the title stays constant year to year. The archived
years and `/past` keep the shared `past` card ("EISS Annual Conference"),
so you don't touch those.

Add a new entry to `scripts/make-share-cards.py` → `CARDS`:

```python
{"slug": "<YEAR>", "i18n": {
    "en": {"eyebrow": "ESSC <YEAR>", "title": "European Security Studies Conference",
           "subtitle": "<DD>–<DD> <Month> <YEAR> · <VENUE>"},
    "fr": {"eyebrow": "ESSC <YEAR>", "title": "Conférence européenne d'études de sécurité",
           "subtitle": "<DD>–<DD> <mois> <YEAR> · <VENUE>"},
    "de": {"eyebrow": "ESSC <YEAR>", "title": "Europäische Konferenz für Sicherheitsstudien",
           "subtitle": "<DD>.–<DD>. <Monat> <YEAR> · <VENUE>"},
}},
```

The conference cards are photo cards (#2435). Add `"photo": "<path under
src/assets/images/>"` to the entry, with a wide shot from a past edition that
EISS may use for social sharing, and add the photo's description in the three
languages to `PHOTO_ALT` in the same script. Without a photo the card falls
back to the dark ground with the EISS constellation.

Then:

```
python3 scripts/make-share-cards.py
```

The script writes `<YEAR>-meta.jpg`, `<YEAR>-meta.fr.jpg`, `<YEAR>-meta.de.jpg`
to `src/assets/images/`, and rewrites `src/_data/shareCardAlt.json`, the
text of each card that `base.njk` gives as the preview image's alt. Commit
both. Point the new page's front-matter `metaImage`
(EN + FR + DE) at `/assets/images/<YEAR>-meta.jpg`.

## 4. Update the i18n drift state

Each new `.njk` source page that has translations needs to be tracked
by the drift checker:

```bash
python3 scripts/check-i18n-drift.py --mark-fresh src/<YEAR>.njk fr
python3 scripts/check-i18n-drift.py --mark-fresh src/<YEAR>.njk de
```

This stamps the source hash so CI doesn't immediately flag the new
translations as stale. The script will fail with a "no entry for…"
error until you add the entry — open `data/i18n-state.json` and add:

```json
"src/<YEAR>.njk": {
  "fr": { "file": "src/<YEAR>.fr.njk", "source_sha1": "...", "translated_on": "<YEAR>-MM-DD", "status": "beta" },
  "de": { "file": "src/<YEAR>.de.njk", "source_sha1": "...", "translated_on": "<YEAR>-MM-DD", "status": "beta" }
}
```

Then run `--mark-fresh` for each language to fill in the SHA.

## 5. Update the internal dashboard dates

Add the new edition's public dates to the "EISS dates" Google Calendar, one all-day event per date with the label as its title (the event format is in `status/README.md` of the private `workspace-ops` repo), and its internal deadlines to "EISS internal deadlines". Then, in `src/_data/site.js`, replace `keyDates`, which stays as the fallback, with the same public dates. Give each date that opens a stage of the year a `stage`, a `step` (the short name the dashboard's stepper shows, "Call open", "Review") and `links`. The conference stage comes from the edition in `conferences.js`. `/internal.html` reads this one list for the deadline tile, the stepper and the Key dates timeline, and the build stops on a stage with no `step` or a date listed twice.

**Conference pace.** When the edition's Indico event exists, give the *EISS Website Sync Bot* the *Abstracts* and *Registration (check-in only)* permissions on it (Settings > Protection > Permissions). The daily *Sync conference pace* workflow then records its abstracts and registrations for the dashboard. It finds the event by the `startDate` above, so the two must match. Details in [conference-pace.md](conference-pace.md).

## 5a. The call-for-papers state

This state is a kept template. It was designed for the 2027 edition (#2141) and is meant to be reused every year, so nothing in it is deleted when a page moves on to its programme.

**What it is made of**

| Piece | File | Role |
| --- | --- | --- |
| Page skeleton | `docs/templates/conference-page-call-state.njk` (+ `.fr`, `.de`) | The whole page in its call state: hero, section bar, organisers strip, "Two events" card, the call, chairs, venue, funding. A snapshot of `src/2027.njk`, not built. |
| The call | `src/_includes/cfp.njk` | Submission types, key dates timeline, closed panels as `<details>`, format and funding, prize. Trilingual. Reads `conferences.byYear[year].cfp`. |
| Section bar | `src/_includes/conf-nav.njk` | The bar pinned under the header. Trilingual. |
| Styles | `site.css`, sections "call for papers (cfp.njk)" and "conference section bar (conf-nav.njk)" | The `cfp-` and `confnav` classes. |
| Script | `theme.js`, "Conference section bar" block, and the print block's `.cfp-panel details` selector | Marks the section on screen and opens the panels for printing. |

**Starting a new edition's call**

1. Copy the three template files to `src/<YEAR>.njk`, `.fr.njk` and `.de.njk`. Replace what names 2027 or Belgrade: `permalink`, `title`, `metaImage`, `alternates`, `{% set year %}`, the Training School uid, the hero copy, the host in `jointOrgs`, the chairs' names and the venue card.
2. Add the edition's `cfp` object to `conferences.js` (described below). The page shows a "coming soon" card until `cfp.published` is true.
3. Keep the ids `call-for-papers`, `key-dates`, `closed-panels`, `format`, `chairs` and `venue`. The section bar links to them.
4. Mirror the call on NetSec's ESSC page (CLAUDE.md §6). Its template is `docs/templates/essc-call-state.html.txt` in `netsec.github.io`.

**When the programme goes live**

Swap the `cfp.njk` include for the programme blocks from `docs/templates/conference-page-programme-state.njk`. Leave `cfp.njk`, `conf-nav.njk`, their styles and their script in the repository: no page uses them between a programme going live and the next call, and they are not dead code. If the page keeps a section bar in its programme state, give `conf-nav.njk` a second list of links for that state instead of writing a new bar. If `cfp.njk` or `conf-nav.njk` changes in a way the page skeleton depends on, refresh the three template files from the live call-state page in the same PR.

**The include and its data**

`src/_includes/cfp.njk` renders the call section of a conference page. Each closed panel is a `<details>` (`.cfp-panel`), with the chair outside the `<summary>`, since the build links chair names to profiles. `src/_includes/conf-nav.njk` is the section bar pinned under the header while the call is published: its links name the ids `call-for-papers`, `key-dates`, `closed-panels`, `format`, `chairs` and `venue`, so a page that includes it keeps those ids. `theme.js` marks the section on screen. The edition's entry in `conferences.js` carries a `cfp` object: `published` (the switch), `opens` (the day the call is issued), `submitUrl` (the Indico event), `pdf` and `themes` (one entry per closed panel). The key dates are every EISS date on the "EISS dates" calendar after `opens` and before the conference, so they match `/internal.html`. NetSec's ESSC page gives only the proposals deadline and links here. While `published` is false the page keeps its "coming soon" card. Fill `themes` and switch `published` on in one PR, and only once the call is approved (for 2027, EISS and COST: EISSeuropa/netsec.github.io#1563). Both repositories are public, so unapproved text stays out of them until then.

## 6. Verify and ship

```bash
npx @11ty/eleventy
python3 scripts/check-i18n-drift.py
```

Both should succeed. Open `_site/index.html` and `_site/past.html` to
check the homepage hero and archive list. Commit, push, merge.

## When the conference is over

The page placement is automatic: the `endDate` field in `conferences.js`
moves the entry from `next`/`upcoming` to `past` on the next build, and
the deploy workflow's daily schedule
([`.github/workflows/deploy.yml`](../.github/workflows/deploy.yml))
advances the cut-off within ~24 hours of the end date without any manual
action.

One manual step for the **share card**: retire the just-past edition's
bespoke card so the archive reads with the shared "EISS Annual
Conference" card.

- Point that year's page front-matter `metaImage` (EN + FR + DE) back at
  `/assets/images/past-meta.jpg`.
- Remove the year's entry from `CARDS` in `scripts/make-share-cards.py`
  and delete its `<year>-meta.*` files (otherwise the generator keeps
  producing an unreferenced per-year card — a `check-build-sanity` /
  orphan check will flag it). Then run
  `python3 scripts/make-share-cards.py --alt-only` to drop its alt text
  from `src/_data/shareCardAlt.json`.

A second one for the **Atlas card**, which is drawn from the corpus and so
carries the paper, author and theme counts as they stood when it was last
generated (#1545). A new edition changes all three, so redraw it in all
three languages:

```bash
python3 scripts/make-share-cards.py anthology-atlas
```

The daily roadmap refresh redraws it, and the Anthology and Atlas theme
cards, within a day of the corpus changing (`make-share-cards.py --refresh`,
#2157). Run the command to have it at once. See
[anthology-machine-readable.md](anthology-machine-readable.md#the-atlas-card-is-the-map).

This is the same swap, in reverse, that step 3 does for the new edition,
so at any time exactly one edition (the upcoming / live one) carries the
full-name card and everything else shares the archive card.

**Pull the abstracts.** The printed programmes transcribed into
`src/_data/archiveProgrammes.js` carry no abstracts, but Indico holds
them. Add the edition's year → Indico event id to the `EVENTS` map in
[`scripts/sync-abstracts.mjs`](../scripts/sync-abstracts.mjs) and run
`node scripts/sync-abstracts.mjs`. It refreshes
`src/_data/paperAbstracts.json`, with any leading "Abstract:" heading,
"Authors:" line or form label removed (#2446). `archiveProgrammesEnriched.js` merges
each abstract onto the matching programme entry by title, and the
archive programme grid renders it. Matching is exact on the normalised
title, so an abstract whose Indico title differs from the transcription
simply does not attach (no harm, just a gap).

The sync **overwrites `paperAbstracts.json` wholesale** (it rebuilds the
map from the `EVENTS` editions, it does not merge) and reads
**contribution-level descriptions only**. Two kinds of abstract it
cannot pull therefore live in a separate file,
`src/_data/paperAbstractsManual.json`, which the sync never touches
(both are merged at build time): abstracts for pre-Indico editions, and
**subcontribution-level abstracts** — papers run as subcontributions of
a panel. Indico's export API does not expose subcontribution
descriptions at any detail level or auth, so hand-add those from the
organisers' files. Put any such abstract there, never in
`paperAbstracts.json`.

Authors can also send an abstract or a correction by email, through the "Let us know" link in the Anthology notice (#1863). Before adding an emailed abstract, check that the paper is `abstractEligible` (keynotes, roundtables and posters are not) and that the sender is an author. It then goes in `paperAbstractsManual.json` like the others. Corrections to titles or authors go to the programme source the entry came from.

After syncing, run `node scripts/check-abstract-coverage.mjs` to see
which abstracts failed to attach: it lists every stranded entry by
year with its closest programme title, so title drift is easy to tell
apart from a paper genuinely absent from the programme. To reconcile
drift, map the synced title to the programme title in
`src/_data/paperAbstractAliases.json` (when the programme title is the
one to keep, e.g. correct British spelling) or fix the typo in
`archiveProgrammes.js` (when the programme is the wrong one). This is
also a release-time cross-check (the `release-cross-check` skill), and the
`abstract-coverage.yml` workflow runs the same check every four months.

If you want to keep the just-past year's button in the homepage hero
for a few days after, edit `src/_data/conferences.js` and bump that
year's `endDate` to a date a week or two later. Reset when you're
ready to switch the highlight to next year.
