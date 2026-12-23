// Unit tests for the Anthology corpus layer (#2518): corpus.js, paperIndex.js,
// paperPages.js, nameKey.js, citations.js and paperAdjacency.js. Each test
// pins a defect the December 2026 audit found, so it cannot come back
// silently. Run: node --test scripts/test-corpus.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const corpus = require("../src/_data/corpus.js");
const paperIndex = require("../src/_data/paperIndex.js");
const paperPages = require("../src/_data/paperPages.js")();
const nameKey = require("../src/_data/nameKey.js");
const { bySlug } = require("../src/_data/citations.js");
const { subjectPanel } = require("../src/_data/paperAdjacency.js");

const norm = (t) => String(t).toLowerCase().replace(/\s+/g, " ").trim();

test("one title at one event by different people stays separate papers (#2501)", () => {
  // Roundtable contributions share a title. Merging them dropped people
  // from the corpus and gave the survivor everyone's names.
  const groups = new Map();
  paperIndex.papers.forEach((p) => {
    const k = `${norm(p.title)}::${p.year}::${p.conferenceUrl}`;
    if (!groups.has(k)) groups.set(k, []);
    groups.get(k).push(p);
  });
  for (const [k, ps] of groups) {
    if (ps.length < 2) continue;
    for (let i = 0; i < ps.length; i++) {
      for (let j = i + 1; j < ps.length; j++) {
        const a = new Set(ps[i].authors.map(nameKey));
        const shared = ps[j].authors.map(nameKey).filter((n) => n && a.has(n));
        assert.equal(shared.length, 0, `${k} is split although it shares ${shared.join(", ")}`);
      }
    }
  }
  // The 2023 Ukraine roundtable (24 February 2023): six people, one title.
  const roundtable = paperIndex.papers.filter((p) => p.year === 2023 && /^roundtable contribution$/i.test(p.title));
  assert.equal(roundtable.length, 6);
  const slugs = paperIndex.papers.map((p) => p.slug).filter(Boolean);
  assert.equal(new Set(slugs).size, slugs.length, "two papers share a slug");
});

test("the editions count is the number of distinct events (#2501)", () => {
  const events = new Set(paperIndex.papers.map((p) => p.conferenceUrl));
  assert.equal(paperIndex.stats.editions, events.size);
});

test("the fact sheet counts an annual conference's own papers only", () => {
  // The #EISS10 throwbacks quote these as "N of its papers". Counting by year
  // added the other events of 2019, 2023 and 2024 to the conference.
  const facts = require("../src/_data/facts.js");
  for (const e of facts.conferences.editions) {
    const own = paperIndex.papers.filter((p) => p.conferenceUrl === `/${e.year}.html`).length;
    assert.equal(e.papers, own, `${e.year}`);
  }
});

test("every paper page names at least one author (#2504)", () => {
  const empty = paperPages.filter((p) => !p.authorsLinked || !p.authorsLinked.length).map((p) => p.slug);
  assert.deepEqual(empty, []);
  const bibs = bySlug();
  for (const p of paperPages) {
    const entry = bibs[p.slug];
    if (entry) assert.match(entry.bib, /^\s*author\s*=\s*\{.+\}/m, `${p.slug}.bib has no author`);
  }
});

test("BibTeX authors are written surname first (#2504)", () => {
  const entry = bySlug()["2024-the-utility-of-foreign-volunteers-in-ukraine"];
  assert.ok(entry, "fixture paper is missing");
  assert.match(entry.bib, /author = \{Parcels, Zachariah\}/);
});

test("catch-all panels are not a subject for related papers (#2509)", () => {
  assert.equal(subjectPanel("Poster session"), false);
  assert.equal(subjectPanel("Posters"), false);
  assert.equal(subjectPanel("Session III"), false);
  assert.equal(subjectPanel("Panel 4"), false);
  assert.equal(subjectPanel("Nuclear deterrence after Ukraine"), true);
});

test("related papers on a poster paper do not lead with posters on other subjects (#2509)", () => {
  const nuclear = paperPages.find((p) => /nuclear war cannot be won/i.test(p.title));
  assert.ok(nuclear, "fixture paper is missing");
  const top = (nuclear.related || []).slice(0, 2);
  assert.ok(top.length, "no related papers");
  top.forEach((r) => assert.match(r.title, /nuclear|deterr|arms control|escalat|bomb|proliferat/i, `${r.title} leads the list`));
});

test("surname particles stay with the surname", () => {
  assert.deepEqual(corpus.splitName("Ursula von der Leyen"), { given: "Ursula", surname: "von der Leyen" });
  assert.deepEqual(corpus.splitName("Jan van Hooft"), { given: "Jan", surname: "van Hooft" });
  assert.deepEqual(corpus.splitName("Madonna"), { given: "", surname: "Madonna" });
});

test("name keys fold accents and drop particles and titles", () => {
  assert.equal(nameKey("Dr Anna Müller"), "anna muller");
  assert.equal(nameKey("José da Silva"), "jose silva");
  assert.equal(nameKey("Prof. Jean-Luc Picard PhD"), "jean picard");
  assert.equal(nameKey("Plato"), "");
});

// Letters with no decomposition (Ł, Ø, ß) are dropped rather than folded, so
// "Łukasz" keys as "ukasz". The fix changes a key NetSec reads, so it ships
// with NetSec in step (#2517).
test.todo("name keys fold letters with no decomposition (#2517)");

// Author pages (#2522) and badges (#2525).
const authorPages = require("../src/_data/authorPages.js");
const badges = require("../src/_data/badges.js");

test("every author has a page, under their by-person slug", () => {
  const optOut = new Set(require("../src/_data/authorPagesOptOut.json").slugs);
  const slugs = new Set(authorPages.map((a) => a.slug));
  assert.equal(slugs.size, authorPages.length, "two author pages share a slug");
  corpus.speakers.forEach((s) => assert.equal(slugs.has(s.slug), !optOut.has(s.slug), s.slug));
  authorPages.forEach((a) => assert.ok(a.papers.length, `${a.slug} has no papers`));
});

test("an author who opted out links to their by-person entry", () => {
  const s = corpus.speakers[0];
  assert.equal(authorPages.authorHref(s), `/people/${s.slug}.html`);
  authorPages.optOut.add(s.slug);
  try {
    assert.equal(authorPages.hasPage(s), false);
    assert.equal(authorPages.authorHref(s), `/anthology.html?person=${s.slug}`);
  } finally {
    authorPages.optOut.delete(s.slug);
  }
});

test("paper authors link to author pages", () => {
  const linked = paperPages.flatMap((p) => p.authorsLinked).filter((a) => a.url);
  assert.ok(linked.length > 400);
  linked.forEach((a) => assert.match(a.url, /^\/people\/[a-z0-9-]+\.html$|^\/anthology\.html\?person=/));
});

test("ORCID links are well-formed", () => {
  authorPages.filter((a) => a.orcid).forEach((a) => assert.match(a.orcid, /^https:\/\/orcid\.org\/\d{4}-\d{4}-\d{4}-\d{3}[\dX]$/));
});

test("every edition has a badge, and every author page names one", () => {
  const files = new Set(badges.map((b) => b.slug));
  assert.equal(files.size, corpus.editions.length);
  authorPages.forEach((a) => assert.ok(files.has(a.latestBadge), `${a.slug}: no badge ${a.latestBadge}`));
});

// The field in numbers (#2524).
const fieldReport = require("../src/_data/fieldReport.js");

test("the report and the Anthology count the same papers per edition", () => {
  fieldReport.rows.forEach((r) => {
    const n = paperIndex.papers.filter((p) => p.year === r.year && /^(EISS|ESSC)$/.test(p.conferenceLabel)).length;
    assert.equal(r.papers, n, `${r.label}`);
  });
  assert.equal(fieldReport.papers, fieldReport.rows.reduce((s, r) => s + r.papers, 0));
});

test("every chart has one column per edition, inside its plot", () => {
  for (const [name, ch] of Object.entries(fieldReport.charts)) {
    assert.equal(ch.bars.length, fieldReport.rows.length, name);
    ch.bars.forEach((b) => assert.ok(b.top >= ch.PAD.top - 0.5 && b.top <= ch.base, `${name} ${b.year}`));
  }
});
