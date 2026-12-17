// The index behind the topic search in the Anthology's by-person view
// (#2523), emitted to /data/anthology-topics.json by
// src/anthology-topics-json.njk and fetched only when a reader first types a
// topic. It holds what the paper pages already publish: titles, abstracts,
// themes, editions and author names. Authors who opted out of an author page
// (authorPagesOptOut.json) are left out, and so are papers with no author
// left. Matching runs in the browser, in src/assets/js/anthology-topic.js.
const corpus = require("./corpus.js");
const paperIndex = require("./paperIndex.js");
const authorPages = require("./authorPages.js");

const themeKeyByEn = new Map(Object.entries(corpus.themeLabels).map(([k, v]) => [v.en, k]));
const pageBySlug = new Map(authorPages.map((a) => [a.slug, a]));
const speakerByKey = new Map(corpus.speakers.map((s) => [s.key, s]));

const authors = [];
const authorIdx = new Map();
function idxOf(s) {
  if (!authorIdx.has(s.slug)) {
    const page = pageBySlug.get(s.slug);
    authorIdx.set(s.slug, authors.length);
    // [name, affiliation, author page, NetSec profile]
    authors.push([s.name, s.affiliation || "", `/people/${s.slug}.html`, (s.netsec && s.netsec.url) || ""]);
    if (!page) throw new Error(`anthologyTopics: ${s.slug} has no author page`);
  }
  return authorIdx.get(s.slug);
}

const papers = [];
for (const p of paperIndex.papers || []) {
  const people = (p.authors || [])
    .map((n) => speakerByKey.get(corpus.canonicalKey(n)))
    .filter((s) => s && authorPages.hasPage(s));
  if (!people.length) continue;
  // [title, abstract, theme keys, year, edition, edition URL, paper page or "", author indexes]
  papers.push([
    p.title,
    p.abstract || "",
    (p.theme || []).map((t) => themeKeyByEn.get(t)).filter(Boolean),
    p.year || 0,
    `${p.conferenceLabel} ${p.year}`,
    p.conferenceUrl || "",
    p.paperUrl || "",
    [...new Set(people.map(idxOf))],
  ]);
}

module.exports = { version: 1, authors, papers };
