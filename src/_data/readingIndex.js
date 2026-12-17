// The index behind reading lists (#2526), emitted to /data/reading-index.json
// by src/reading-index-json.njk. A reading list lives in the reader's own
// browser (localStorage, key `eiss-reading-list`) as a list of paper slugs.
// A shared list travels as a link of short codes instead, since twenty slugs
// would make a link of 2,000 characters: /reading-list.html?r=k3f9a.x81bq.
//
// The code is the first five base-36 digits of an FNV-1a hash of the slug, so
// it stays the same from one build to the next while the slug does. The build
// fails on a collision. Five digits give 60 million values for about 500
// papers, so a collision is unlikely, and the fix would be a sixth digit.
//
// Each entry is [code, title, authors, edition label, year, link]. The link is
// the paper page, or the programme slot for a paper with no page (no
// abstract). The citations come from /data/citations.json.
const paperIndex = require("./paperIndex.js");

function code(slug) {
  let h = 0x811c9dc5;
  for (let i = 0; i < slug.length; i++) {
    h ^= slug.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h.toString(36).padStart(7, "0").slice(0, 5);
}

const papers = {};
const seen = new Map();
for (const p of paperIndex.papers || []) {
  if (!p.slug || papers[p.slug]) continue;
  const c = code(p.slug);
  if (seen.has(c)) {
    throw new Error(`readingIndex: ${p.slug} and ${seen.get(c)} share the code ${c}. Lengthen the code.`);
  }
  seen.set(c, p.slug);
  papers[p.slug] = [c, p.title, (p.authors || []).join(", "), p.conferenceLabel || "", p.year || 0, p.paperUrl || p.programmeUrl || p.conferenceUrl];
}

module.exports = { version: 1, papers };
module.exports.code = code;
