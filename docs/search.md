# Site search (Pagefind)

How the site-wide search works, and why it looks "broken" locally.

## Architecture

- **UI**: the header search button (`[data-search-trigger]`) and the
  shortcuts Cmd/Ctrl-K and `/` open the modal in
  `src/_includes/search-modal.njk`. Behaviour + result rendering live in
  `src/assets/js/search.js`; styling is in `site.css` under
  `/* site search modal */`.
- **Index**: [Pagefind](https://pagefind.app). The index
  (`/pagefind/pagefind.js` + wasm shards) is generated **at deploy
  time** by `npx pagefind --site _site` in
  `.github/workflows/deploy.yml`, after the Eleventy build. It is **not**
  committed and is **not** produced by the local `eleventy` build.
- **Scope**: site chrome carries `data-pagefind-ignore` (the
  sticky-chrome in `base.njk`, the footer, the search modal), so only
  `<main>` content is indexed.

## Why local search shows "unavailable"

`search.js` lazy-imports `/pagefind/pagefind.js` on first open. That file
only exists on the deployed site, so on a local `eleventy --serve` the
import fails and the modal shows the "available on the published site"
notice instead of erroring. **This is expected.** The modal chrome,
keyboard shortcuts, and open/close still work locally for layout checks;
only results need the deployed index.

## Per-person search (bio stubs)

`/board` is one page, so indexing it whole means a name search returns
the board page, not the person. To make individual people searchable
(NetSec parity), `src/_data/searchBios.js` flattens `board.json`
(members + support) into one record per person per locale, and
`src/search-bios.njk` emits a minimal stub at
`/search/bios/<lang>/<slug>.html` for each. Pagefind indexes the stub's
body (name, role, affiliation, themes); the stub is `noindex` for search
engines and redirects a human click to the canonical board anchor
`/board[.lang].html#<slug>`. The anchor id is rendered by
`person-card.njk` from the same slug (`boardSorted.js`), so the two
always line up — keep the two `slugify` copies identical.

Stubs are `eleventyExcludeFromCollections`, so they never reach
`sitemap.xml` or the visual sitemap.

## Verifying after deploy (issue #359)

The bio-stub indexing can only be confirmed on the deployed site (the
index isn't built locally). After a deploy, check on
<https://eiss-europa.com>:

1. Searching a board member's name (e.g. "Hugo Meijer") returns that
   person as a top result, and clicking it lands on their card on
   `/board`.
2. Searching a research theme (e.g. "deterrence") surfaces the relevant
   people.
3. The same holds on the FR and DE sites (the per-locale stubs).

If results don't appear, confirm the deploy ran `pagefind --site _site`
after the build and that `/search/bios/` is present in the published
output.

## Results from netsec-cost.eu (#2480)

On first open, once this site's index is loaded, `search.js` reads both
sites' `pagefind-entry.json` in the background. When they report the same
Pagefind version, it opens the NetSec index as a Pagefind instance of its
own (`createInstance`, wrapped by `sisterIndex()` in `search-expand.js`).
Each query then searches the two indexes apart and in parallel, in the
page's language, so NetSec pages never take the places of this site's
results. NetSec results come back with absolute URLs. They render after
this site's results, at most three, as a labelled group of the listbox (a
`<ul role="group">` labelled "From netsec-cost.eu"). The keyboard order
stays one list. netsec-cost.eu searches this site's index the same way.

Pagefind's `mergeIndex` was tried first and dropped: it ranks both sites
in one list, so the larger site filled the 24 results loaded, and one
failed NetSec file made every later search on the page fail.

The sister site is the `data-search-sister` attribute of the modal
(`search-modal.njk`). Every NetSec step has a time limit of 1.5 seconds
and resolves to no NetSec results when it fails: the versions differ,
the site is slow or unreachable, or a file is missing after a NetSec
deploy. After one load that came to nothing, later queries stop waiting
for it. This site's results never fail with it.

When this site has pages with every word, NetSec pages with only some of
the words are left out of the group. Both sites pin Pagefind in
`package-lock.json` and Dependabot bumps each separately, so the weekly
run of `link-check.yml` runs `scripts/check-pagefind-pairing.mjs` against
the two live sites and fails on a mismatch, which `failure-alarm.yml`
sends to admin@. The fix is to merge the pending Pagefind update on the
site that is behind. Pull requests skip that step.

The browser fetches index files from netsec-cost.eu. The privacy notice
says so (§5).

## When no page has every word (#2481)

Pagefind returns only pages that contain every word of the query. When
the query returns nothing on this site and has two or more words, `search.js` searches
each word of three letters or more (or a two-capital acronym) on its own,
ranks pages found by more of the words first, and says above the results
which words matched. The NetSec group does the same on its own index. The
logic is `searchAll()`, `partialTerms()` and `mergeResults()` in
`src/assets/js/search-expand.js`.

## Synonyms and the theme link (#2482)

`src/_data/searchSynonyms.json` holds groups of terms that mean the same
thing, in English, French and German, with acronyms. `searchVocabulary.js`
adds the 17 Anthology themes with their labels and their Atlas theme page
per locale, and `search-synonyms.njk` publishes the result as
`/data/search-synonyms.json`. netsec-cost.eu reads the same file.

When a query contains a term of a group, `search.js` also searches it with
each other term of the group in its place (four extra searches at most)
and merges the results by score. A query matching a group with a `theme`,
or naming a theme, shows one link under the status line to that theme's
Atlas page. Matching ignores case and accents. A two-capital acronym (UN,
EU, MC) matches only in capitals, as "un" is a French word.

To add a group, add `{ "terms": [...], "theme": "<key>" }` to
`searchSynonyms.json`, with `theme` only when the group belongs to one of
the 17 themes (keys in `corpus.js`). Keep each term in one group.
`node --test scripts/test-search-expand.mjs` (run by Build sanity) checks
the file. The expansion code is `src/assets/js/search-expand.js`, and
netsec-cost.eu carries an identical copy: change both together.

## Result-type chips (#2483)

`base.njk` gives every indexed page a `type` (`paper`, `conference`,
`news`, `belvedere`, `page`) as Pagefind metadata, from its URL. Bio stubs
keep `kind:person`. Paper pages also carry their `edition` ("ESSC 2024"),
shown under the title. `search.js` loads the top 24 results and, when they
mix types, shows toggle chips (All, Papers, People, Conferences, News and
Belvedere, Other pages). Each type chip shows its count over those
results and lists them all. All lists the first eight and has no count. A chip re-renders
from the results in hand and resets to All on a new query.

## Opening search with a query

A `[data-search-trigger]` with `data-search-query="…"` opens the modal with
that query run. The dashboard's "Search everywhere" row uses it (#2485).

## Probe queries

After a deploy, run these on <https://eiss-europa.com> and compare with the
figures from 16 December 2026, before these changes, in brackets:

| Query | Page | Expect |
|---|---|---|
| UAV | / | drone papers, the Emerging domains theme link (3 results) |
| dissuasion | / | deterrence papers, the Deterrence theme link (2 results) |
| Abschreckung | /index.fr.html | deterrence papers, the "Dissuasion" theme link |
| STSM | / | NetSec's Grants page under "From netsec-cost.eu" |
| deterrence | / | chips, Papers first |
