/* How related are two papers? (#1148, #1188)
 *
 * One definition of corpus adjacency, shared by the two surfaces that render
 * it, so the weights cannot drift apart:
 *   - paperPages.js  — the "Related in the Anthology" list on each landing
 *                      page, over the ~315 papers that have one.
 *   - anthologyAtlas.js — the optional paper-to-paper edge layer on the
 *                      Atlas's Papers lens, over all 511 papers.
 *
 * Scored, not clustered. A shared author is the strongest signal (people
 * carry research agendas across editions), a shared panel next (a programme
 * committee put them in the same room), a shared research theme weakest
 * because many papers share one. Ties break toward the nearer edition.
 *
 * Input is paperIndex-shaped rows: { slug, authors[], theme[], panel, year }.
 * Author identity goes through the shared NetSec-compatible nameKey, so
 * spelling and diacritic variants of the same person still join.
 *
 * ponytail: O(n²) pairwise scan, ~130k comparisons at 511 papers, a few ms
 * at build time. Precompute a theme -> papers index if the corpus 10×es.
 */
const nameKey = require("./nameKey.js");

const WEIGHT_AUTHOR = 5;
const WEIGHT_PANEL = 3;
const WEIGHT_THEME = 2;
// Text similarity (#2484), on the paper pages only: paperPages.js passes the
// build-time neighbours of semanticNeighbours.json, the Atlas does not. A
// cosine of 0.62 (the stored minimum) adds 0.7, a near-duplicate subject at
// 0.85 adds 3: more than a shared theme, less than a shared author.
const WEIGHT_SEMANTIC = 10;
const SEMANTIC_FLOOR = 0.55;

// A panel whose title names no subject says nothing about what two papers
// share (#2509): poster sessions, and slot numbers such as the 2019 "Session
// I" to "IV". Sharing one scores nothing, or a poster-session neighbour on an
// unrelated subject outranks a close text match. The same two classes
// scripts/untagged-papers.mjs reports, which imports these patterns.
const POSTER_PANEL = /poster/i;
const PLACEHOLDER_PANEL = /^(session|panel|paper session)\s*[IVXLC0-9]+\s*$/i;
function subjectPanel(panel) {
  const t = String(panel || "").trim();
  return !!t && !POSTER_PANEL.test(t) && !PLACEHOLDER_PANEL.test(t);
}

// Per-paper matching sets, built once so the pairwise loop stays cheap.
function indexOf(papers) {
  return papers.map((p) => ({
    authorKeys: new Set((p.authors || []).map(nameKey).filter(Boolean)),
    themes: new Set(p.theme || []),
  }));
}

// For each paper, its top `max` neighbours as { index, score, dist }, best
// first. Papers with no shared anything get an empty list. `similar`, when
// given, maps a slug to [[slug, cosine], ...] (semanticNeighbours.json).
function neighbours(papers, max, similar) {
  const meta = indexOf(papers);
  return papers.map((p, i) => {
    const sims = new Map((similar && similar[p.slug]) || []);
    const scored = [];
    for (let j = 0; j < papers.length; j++) {
      if (j === i) continue;
      const q = papers[j];
      let sharedAuthors = 0;
      for (const k of meta[j].authorKeys) if (meta[i].authorKeys.has(k)) sharedAuthors++;
      let sharedThemes = 0;
      for (const t of meta[j].themes) if (meta[i].themes.has(t)) sharedThemes++;
      const samePanel = subjectPanel(p.panel) && q.panel === p.panel && q.year === p.year;
      const sim = sims.get(q.slug) || 0;
      const score =
        sharedAuthors * WEIGHT_AUTHOR +
        (samePanel ? WEIGHT_PANEL : 0) +
        sharedThemes * WEIGHT_THEME +
        (sim > SEMANTIC_FLOOR ? (sim - SEMANTIC_FLOOR) * WEIGHT_SEMANTIC : 0);
      if (score > 0) scored.push({ index: j, score, dist: Math.abs((q.year || 0) - (p.year || 0)) });
    }
    scored.sort(
      (a, b) =>
        b.score - a.score ||
        a.dist - b.dist ||
        String(papers[a.index].title).localeCompare(String(papers[b.index].title))
    );
    return scored.slice(0, max);
  });
}

module.exports = { neighbours, subjectPanel, POSTER_PANEL, PLACEHOLDER_PANEL, WEIGHT_AUTHOR, WEIGHT_PANEL, WEIGHT_THEME, WEIGHT_SEMANTIC };
