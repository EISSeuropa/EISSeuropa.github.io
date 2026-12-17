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

## People in search (#2486)

Each board and support member has a profile page, `/board/<slug>.html`
(and `.fr`, `.de`), from `board-profile.njk`. The profile page is what
search finds for a person. `board-profile-body.njk` adds Pagefind
metadata in a hidden block: `kind:person`, `photo`, `initials`, `role`,
`responsibility`, `affiliation`, `flag` (ISO code) and `country`. Each
value is the element's text or an attribute, so commas in a role or an
institution stay intact. The photo uses the key `photo`, since Pagefind
fills `image` with the first picture on the page (a flag) when a person
has none.

`search.js` renders these as a person card: a round photo (or the
initials on a tinted disc), the name, the role as a pill, the
responsibility and affiliation with a round flag, and two lines of
matched text. When every highlighted word is part of the name, the card
leaves the matched text out, since it would only repeat the header. The
back link and the initials on the profile page are `data-pagefind-ignore`. NetSec directory members in the netsec-cost.eu group get
the same card from their bio stubs (`kind:bio`, `photo`, `position`,
`affiliation`, `country`), and link to their NetSec profile page,
`/people/<slug>.html` in the page's language. A NetSec role joins its
parts with " · " and names the country among them ("Management
Committee · Serbia · WG1 Leader"). The card drops the country part, which
the flag shows, and gives each other part a chip of its own. A chip has
`--radius-sm` corners, a pill on one line and a rounded box when a long
role wraps on a phone.

The NetSec hovercard in the speakers index (`speaker-netsec-card`) is
`data-pagefind-ignore`: it repeats the speaker's NetSec role and
affiliation, and its spans ran into one another in excerpts.

Until December 2026, search-only stubs at `/search/bios/<lang>/<slug>.html`
indexed each person too, from before the profile pages existed. A name
search then listed the person twice with the same title (#2486). The
stubs are gone.

## Verifying after deploy (issue #359)

After a deploy, check on <https://eiss-europa.com>:

1. Searching a board member's name (e.g. "Hugo Meijer") returns their
   person card once, and it opens their profile page.
2. Searching a research theme (e.g. "deterrence") surfaces the relevant
   people.
3. The same holds on the FR and DE sites.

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
stays one list.

The group sits in a tinted panel in NetSec's blue (#2494). Its label shows
NetSec's lockup before the words: `SISTER_LOGOS` in `search.js` names the
light and dark PNGs in netsec-cost.eu's `assets/images/brand/`, loaded
lazily from that site with empty alt text, since the label's words already
name the site. CSS shows the one that matches the theme, and an image that
fails to load is removed, leaving the words. Each NetSec row ends with an
arrow (`.search-result-external`, hidden from screen readers), and the
selected row takes the dialog's background with a ring in the panel's
colour. netsec-cost.eu mirrors this with the EISS lockup on a panel in
EISS blue. netsec-cost.eu searches this site's index the same way.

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

## Words an index lacks (#2490)

Pagefind answers a word missing from its index with the pages for a
shorter start of it. On netsec-cost.eu, which has no page for Adam
Gajdosik, "Gajdosik" found the Glossary and "Grants & Calls" through
"(GA)" and "GACs". `searchAll()` loads the first page of each result list
and drops the list when a highlighted word of its excerpt shares too
little of its start with every searched word (`strayMatch()`). The
threshold is four letters, or all but one of a shorter word, which keeps
stems and prefixes: "wars" still finds "warfare", "policies" finds
"Policy", "intern" finds "International". Four letters may also sit
inside a highlighted word, where the source ran words together
("conflictDeterrenceIntelligence" for "deterrence"). A dropped list counts as empty,
so the per-word fallback above then runs on the words that do match.
Every page of a list matched the same index words, so the first page
decides for the list. The check applies to both sites' results.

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

## Topic search in the Anthology (#2523)

The Anthology's by-person view has a second search field, "Find authors by
topic", separate from site search. `src/_data/anthologyTopics.js` publishes
`/data/anthology-topics.json` (every paper's title, abstract, theme keys,
edition and authors, about 200 KB compressed), and
`src/assets/js/anthology-topic.js` fetches it with
`/data/search-synonyms.json` and `search-expand.js` only when a reader first
types a topic. It does not use Pagefind.

Each synonym group the query names becomes one concept with all its terms
as alternatives, and every other word of three letters or more is a concept
of its own. A paper scores 3 for a concept in its title and 1 in its
abstract, times the concept's rarity across the corpus. A paper in the
theme a concept points to gets 0.5 without the words, which lifts it but
never makes a match. A paper matches when it has every concept, and when
fewer than eight do, papers with some of them follow below. An author
ranks by their best paper plus a third of the others. The address carries
the query as `?topic=`. Authors in `authorPagesOptOut.json` are left out.
`node --test scripts/test-anthology-topic.mjs` (run by Build sanity) checks
the matching against the real corpus.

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
