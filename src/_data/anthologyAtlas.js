/* Anthology Atlas data feed, emitted to /data/anthology-atlas.json by
 * src/anthology-atlas.njk, consumed by src/assets/js/anthology-atlas.js.
 *
 * A soft-launch proof of concept (#1124): a force-directed map of the paper
 * corpus, papers ↔ theme hubs. It is a SIBLING of the NetSec Atlas
 * (netsec.github.io#1394) — where NetSec maps *people*, this maps *papers*,
 * so the two don't duplicate each other (CLAUDE.md: don't rebuild NetSec's
 * systems).
 *
 * There is no new derivation pipeline: paperIndex.js already carries the
 * 17-theme multi-tag facet, and that facet *is* the bipartite hub structure.
 * This module just projects the fields the canvas renderer needs into a lean,
 * build-generated JSON — the same emit-a-JSON-permalink pattern as
 * anthologyIndex.js. Nothing here is hand-maintained: change a paper or a
 * theme rule in paperIndex.js and the map (and its stats strip) follow.
 *
 * One record per deduplicated paper:
 *   title      canonical programme title (alias-resolved upstream)
 *   year       conference edition (drives the dot colour ramp)
 *   themes     theme-facet names for this paper (its hub links; [] = UNTAGGED)
 *   authors    display names (byline shown in the hover card)
 *   panel      session/panel title (hover card context)
 *   url        landing page when one exists, else the programme deep-link
 *   hasPage    true when the paper has an Anthology landing page (315/511)
 *   published  true when a confirmed published version is on record (51)
 *   prize      true for a Best Paper Prize winner (4)
 */
const paperIndex = require("./paperIndex.js");
const corpus = require("./corpus.js");
// NetSec-compatible name key (#1129): the same function authorsIndex.js uses,
// so the author-node identity here matches the key NetSec joins members on.
const nameKey = require("./nameKey.js");
const paperAdjacency = require("./paperAdjacency.js"); // shared corpus adjacency (#1148/#1188)
const conferences = require("./conferences.js");

// Canonical theme order = the order themes appear in paperIndex's facet
// (its THEME_MATCH order), so the hub ring is laid out stably build-to-build.
const themes = (paperIndex.themes || []).map((t) => t.name);
const themeRank = new Map(themes.map((t, i) => [t, i]));

// Distinct years, ascending base for the year colour ramp.
const years = (paperIndex.years || []).map((y) => y.year);

// Editions (#1153): the same facet the by-paper Event filter uses, so joint
// events are filterable on their own instead of lumped into their calendar
// year. `key` is the URL-safe form of the edition page path ("/JPW2019.html"
// → "JPW2019"); `short` is the chip label (bare year for the annual
// conferences, a compact name for the joint events); `label` the full name.
const SHORT_EDITION = {
  JPW2019: "JPW 2019",
  "joint-2024": "Sciences Po 2024",
  Ukraine: "Ukraine 2024",
};
const editionKeyOf = (url) => String(url || "").replace(/^\//, "").replace(/\.html$/, "");
const editions = (paperIndex.editions || []).map((e) => {
  const key = editionKeyOf(e.key);
  return {
    key,
    label: `${e.label}${e.year ? " " + e.year : ""}`,
    short: SHORT_EDITION[key] || String(e.year || key),
    year: e.year || null,
    count: e.count,
  };
});

// Paper-to-paper edges (#1188). The same corpus adjacency the landing pages
// render as a "Related in the Anthology" list, projected here as an optional
// edge layer so the Papers lens can be read as a graph rather than a star of
// papers around theme hubs. Each paper offers its top PAPER_EDGE_MAX
// neighbours; pairs are deduped to undirected edges, indexed into papers[].
const PAPER_EDGE_MAX = 3;
const paperEdges = (() => {
  const lists = paperAdjacency.neighbours(paperIndex.papers || [], PAPER_EDGE_MAX);
  const seen = new Set();
  const out = [];
  lists.forEach((list, i) => {
    for (const { index: j, score } of list) {
      const a = Math.min(i, j);
      const b = Math.max(i, j);
      const key = `${a} ${b}`;
      if (seen.has(key)) continue;
      seen.add(key);
      out.push({ a, b, weight: score });
    }
  });
  return out.sort((x, y) => x.a - y.a || x.b - y.b);
})();

// Upcoming programme (#2527). Papers of an edition whose conference has not
// ended yet are new: the programme is out and the conference is ahead. The
// Atlas rings them and offers a control that shows them alone. The mark
// lifts at the first build after the conference's last day (the deploy runs
// daily). With no such edition, `upcoming` is null and nothing shows.
function upcomingEdition(eds, confs, today) {
  const ahead = new Map(
    confs.filter((c) => c.slug && c.endDate && c.endDate >= today).map((c) => [String(c.slug), c])
  );
  const e = eds
    .filter((ed) => ed.count > 0 && ahead.has(ed.key))
    .sort((a, b) => ahead.get(a.key).startDate.localeCompare(ahead.get(b.key).startDate))[0];
  if (!e) return null;
  const c = ahead.get(e.key);
  return { key: e.key, label: e.label, count: e.count, startDate: c.startDate, endDate: c.endDate };
}
const upcoming = upcomingEdition(editions, conferences.all || [], conferences.today);

const papers = (paperIndex.papers || []).map((p) => ({
  title: p.title,
  year: p.year || null,
  edition: editionKeyOf(p.conferenceUrl), // edition filter key (#1153)
  themes: p.theme || [],
  authors: p.authors || [],
  panel: p.panel || null,
  url: p.paperUrl || p.programmeUrl || null,
  hasPage: !!p.paperUrl,
  hasAbstract: !!p.abstract, // coverage overlay (#1152)
  published: !!p.publishedUrl,
  prize: !!p.prize,
  ...(upcoming && editionKeyOf(p.conferenceUrl) === upcoming.key ? { upcoming: true } : {}),
}));

// ── Author lens (#1129) ──────────────────────────────────────────────────
// A second projection of the SAME deduplicated 511-paper universe, read
// per-author instead of per-paper: author nodes anchored to the theme hubs
// they inherit from their papers, with co-author edges drawn on top so
// collaboration clusters settle out.
//
// Author identity is the NetSec name_key (first + last token, initials and
// particles dropped), resolved through the corpus canonical key first so the
// corpus's manual ALIAS merges (e.g. "Marc R. DeVore" → "Marc DeVore") are
// inherited. This is a touch more aggressive than the corpus's own dedup, so
// the node count sits a little below corpus.speakers.
// ponytail: name_key can over-merge true homonyms (two people who share a
// first + last name collapse to one node). Accepted — it's the exact key
// NetSec matches members on, and at this scale the visual clustering makes a
// stray merge low-stakes; the same trade-off authorsIndex.js already ships.

// corpus.speakers is already canonical-key deduped and carries the by-person
// slug + paper count; key it so a paper author name resolves to its speaker.
const speakerByCanon = new Map();
for (const s of corpus.speakers || []) speakerByCanon.set(s.key, s);

// nodeId for a display name: name_key of the resolved speaker's display name,
// falling back to the corpus canonical key when the name has too few tokens
// for a name_key (single-token names are distinct but unmatchable).
function nodeIdFor(name) {
  const canon = corpus.canonicalKey(name);
  if (!canon) return null;
  const s = speakerByCanon.get(canon);
  return nameKey(s ? s.name : name) || canon;
}

// Registry of corpus speakers by nodeId, so each node can pick a primary
// speaker (most papers) for its display name and by-person URL.
const nodeSpeakers = new Map();
for (const s of corpus.speakers || []) {
  const id = nameKey(s.name) || s.key;
  (nodeSpeakers.get(id) || nodeSpeakers.set(id, []).get(id)).push(s);
}

// Aggregate over the deduped paper set: themes (union), years (distinct
// editions), paper count (distinct slugs), and the co-author edge weights.
const nodeData = new Map(); // nodeId -> { themes:Set, years:Set, slugs:Set }
const edgeWeight = new Map(); // "idA\u0000idB" (sorted) -> shared-paper count
(paperIndex.papers || []).forEach((p, paperPos) => {
  const ids = new Set();
  for (const name of p.authors || []) {
    const id = nodeIdFor(name);
    if (id) ids.add(id);
  }
  for (const id of ids) {
    let d = nodeData.get(id);
    if (!d) nodeData.set(id, (d = { themes: new Set(), years: new Set(), editions: new Set(), slugs: new Set(), paperIdx: new Set() }));
    d.paperIdx.add(paperPos); // index into papers[], for the cross-lens jump (#1190)
    for (const t of p.theme || []) d.themes.add(t);
    if (p.year) d.years.add(p.year);
    if (p.conferenceUrl) d.editions.add(editionKeyOf(p.conferenceUrl)); // (#1153)
    if (p.slug) d.slugs.add(p.slug);
  }
  if (ids.size >= 2) {
    const arr = [...ids];
    for (let i = 0; i < arr.length; i++) {
      for (let j = i + 1; j < arr.length; j++) {
        const k = arr[i] < arr[j] ? arr[i] + "\u0000" + arr[j] : arr[j] + "\u0000" + arr[i];
        edgeWeight.set(k, (edgeWeight.get(k) || 0) + 1);
      }
    }
  }
});

const authorNodes = [...nodeData.entries()].map(([id, d]) => {
  const primary = (nodeSpeakers.get(id) || [])
    .slice()
    .sort((a, b) => (b.count || 0) - (a.count || 0) || String(a.slug).localeCompare(String(b.slug)))[0];
  return {
    id,
    name: primary ? primary.name : id,
    // Relative by-person Anthology view (?person=<slug>), matching how the
    // Papers lens links (relative /papers/<slug>.html) — same view authorsIndex
    // computes an absolute URL for, kept relative here so the whole atlas JSON
    // links consistently and stays lean.
    url: primary ? `/anthology.html?person=${primary.slug}` : null,
    themes: [...d.themes].sort((a, b) => (themeRank.get(a) ?? 99) - (themeRank.get(b) ?? 99)),
    years: [...d.years].sort((a, b) => b - a),
    editions: [...d.editions].sort(), // edition filter keys (#1153)
    paperIdx: [...d.paperIdx].sort((a, b) => a - b), // papers[] indices (#1190)
    paperCount: d.slugs.size,
  };
});

// Deterministic order → stable indices for the edge list.
authorNodes.sort((a, b) => a.name.localeCompare(b.name) || a.id.localeCompare(b.id));
const indexOf = new Map(authorNodes.map((a, i) => [a.id, i]));

const authors = authorNodes.map(({ id, ...rest }) => rest);

const coauthorEdges = [...edgeWeight.entries()]
  .map(([k, weight]) => {
    const [ka, kb] = k.split("\u0000");
    return { a: indexOf.get(ka), b: indexOf.get(kb), weight };
  })
  .filter((e) => e.a != null && e.b != null && e.a !== e.b)
  .sort((e1, e2) => e1.a - e2.a || e1.b - e2.b);

module.exports = {
  _doc:
    "Build-generated from src/_data/paperIndex.js for the Anthology Atlas " +
    "canvas renderer (src/assets/js/anthology-atlas.js, #1124/#1129). Do not " +
    "edit by hand — regenerated on every build. `authors[]` + `coauthorEdges[]` " +
    "(a/b index into authors[]) drive the Authors lens.",
  themes,
  years,
  editions,
  upcoming,
  papers,
  paperEdges,
  authors,
  coauthorEdges,
};
// For scripts/test-atlas-upcoming.mjs, outside the JSON the page fetches.
Object.defineProperty(module.exports, "upcomingEdition", { value: upcomingEdition, enumerable: false });
