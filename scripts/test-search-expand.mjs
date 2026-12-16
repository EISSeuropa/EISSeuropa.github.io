// Tests for site search query expansion (#2481, #2482): the synonym file and
// the logic in src/assets/js/search-expand.js. Run: node --test scripts/test-search-expand.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const X = require("../src/assets/js/search-expand.js");
const synonyms = require("../src/_data/searchSynonyms.json");
const vocabulary = require("../src/_data/searchVocabulary.js")();
const corpus = require("../src/_data/corpus.js");

const matcher = X.buildMatcher(vocabulary);

test("every group has two terms or more and a known theme", () => {
  const keys = new Set(Object.keys(corpus.themeLabels));
  synonyms.groups.forEach((g) => {
    assert.ok(Array.isArray(g.terms) && g.terms.length >= 2, `group ${JSON.stringify(g.terms)} needs two terms`);
    if (g.theme) assert.ok(keys.has(g.theme), `unknown theme ${g.theme}`);
  });
});

test("no term sits in two groups", () => {
  const seen = new Map();
  synonyms.groups.forEach((g, i) => {
    g.terms.forEach((t) => {
      // Strict acronyms keep their case, so "EU" and "eu" are different terms.
      const key = /^\p{Lu}{2}$/u.test(t) ? t : X.normalise(t);
      assert.ok(!seen.has(key) || seen.get(key) === i, `"${t}" is in two groups`);
      seen.set(key, i);
    });
  });
});

test("every theme has a label in three languages and an Atlas page", () => {
  assert.equal(Object.keys(vocabulary.themes).length, 17);
  Object.values(vocabulary.themes).forEach((th) => {
    ["en", "fr", "de"].forEach((l) => {
      assert.ok(th.label[l], "label");
      assert.match(th.url[l], /^https:\/\/eiss-europa\.com\/anthology-atlas\/theme\//);
    });
  });
});

test("an acronym expands to its group and its theme", () => {
  const { variants, themes } = X.expand("UAV swarms", matcher);
  assert.ok(variants.includes("drone swarms"));
  assert.deepEqual(themes, ["emerging-domains"]);
  assert.ok(variants.length <= X.MAX_VARIANTS);
});

test("a term in another language finds the English one", () => {
  const { variants, themes } = X.expand("Abschreckung", matcher);
  assert.ok(variants.includes("deterrence"));
  assert.deepEqual(themes, ["deterrence"]);
});

test("accents and case do not matter", () => {
  assert.ok(X.expand("NON-PROLIFERATION", matcher).variants.includes("Nichtverbreitung"));
  assert.ok(X.expand("dissuasion nucleaire", matcher).variants.includes("nuclear deterrence"));
});

test("the longest term wins", () => {
  const { variants, themes } = X.expand("artificial intelligence", matcher);
  assert.ok(variants.includes("AI"));
  assert.deepEqual(themes, ["emerging-domains"]);
});

test("a two-letter acronym matches only in capitals", () => {
  assert.deepEqual(X.expand("un monde", matcher).variants, []);
  assert.ok(X.expand("UN peacekeeping", matcher).variants.includes("United Nations peacekeeping"));
});

test("a theme label typed in full links its theme", () => {
  assert.deepEqual(X.expand("Climat et sécurité", matcher).themes, ["climate-security"]);
});

test("a query with no known term is left alone", () => {
  assert.deepEqual(X.expand("Stockholm", matcher), { variants: [], themes: [] });
});

test("partial terms skip short words and need two words", () => {
  assert.deepEqual(X.partialTerms("STSM in Switzerland"), ["STSM", "Switzerland"]);
  assert.deepEqual(X.partialTerms("STSM"), []);
  assert.deepEqual(X.partialTerms("EU and NATO"), ["EU", "and", "NATO"]);
});

test("merged results keep each page once, best score first", () => {
  const a = [{ id: "p1", score: 1 }, { id: "p2", score: 5 }];
  const b = [{ id: "p2", score: 2 }, { id: "p3", score: 3 }];
  assert.deepEqual(X.mergeResults([a, b]).map((r) => r.id), ["p2", "p3", "p1"]);
  assert.deepEqual(X.mergeResults([a, b], true).map((r) => r.id), ["p2", "p3", "p1"]);
  // The fallback ranks a page found by more words above a better score.
  const words = [[{ id: "p1", score: 1 }], [{ id: "p1", score: 1 }, { id: "p2", score: 9 }]];
  assert.equal(X.mergeResults(words, true)[0].id, "p1");
  assert.equal(X.mergeResults(words)[0].id, "p2");
});

test("searchAll falls back to single words only when no page has them all", async () => {
  const index = { stsm: [{ id: "a", score: 2 }], switzerland: [{ id: "a", score: 1 }, { id: "b", score: 5 }] };
  const search = async (q) => (q.includes(" ") ? [] : index[q.toLowerCase()] || []);
  const r = await X.searchAll(search, "STSM Switzerland", null);
  assert.deepEqual(r.results.map((x) => x.id), ["a", "b"]);
  assert.deepEqual(r.partialWords, ["STSM", "Switzerland"]);
  const full = await X.searchAll(search, "STSM", null);
  assert.equal(full.partialWords, null);
});

test("strayMatch flags a shorter start of a missing word (#2490)", () => {
  // Observed on netsec-cost.eu and eiss-europa.com, December 2026.
  assert.equal(X.strayMatch("Grant Agreement <mark>(GA)</mark> The yearly", "Gajdosik"), true);
  assert.equal(X.strayMatch("<mark>GACs.</mark> COST", "Gajdosik"), true);
  assert.equal(X.strayMatch("Prof. A. <mark>Z.</mark> Smith", "zzqx"), true);
  assert.equal(X.strayMatch("<mark>Po</mark>", "pour"), true);
  assert.equal(X.strayMatch("<mark>Belvedere.</mark>", "being"), true);
  // One stray word in a query of two is enough.
  assert.equal(X.strayMatch("<mark>NATO</mark> and the <mark>(GA)</mark>", "NATO Gajdosik"), true);
});

test("strayMatch keeps stems, prefixes and compounds", () => {
  assert.equal(X.strayMatch("<mark>Warfighting.</mark> <mark>warfare</mark> <mark>War,</mark>", "wars"), false);
  assert.equal(X.strayMatch("<mark>Policy</mark> <mark>Policy.</mark>", "policies"), false);
  assert.equal(X.strayMatch("<mark>Deterrence?</mark>", "deterrent"), false);
  assert.equal(X.strayMatch("<mark>NATO’s</mark> <mark>Alliance's</mark>", "nato alliances"), false);
  assert.equal(X.strayMatch("<mark>land-warfare</mark>", "warfare"), false);
  assert.equal(X.strayMatch("<mark>Deterrence?</mark> <mark>conflictDeterrenceIntelligence</mark>", "deterrence"), false);
  assert.equal(X.strayMatch("<mark>International</mark>", "intern"), false);
  assert.equal(X.strayMatch("<mark>UN</mark> <mark>University</mark>", "UN"), false);
  assert.equal(X.strayMatch("<mark>Europäische</mark>", "europaische"), false);
  assert.equal(X.strayMatch("<mark>Meijer.</mark>", "meijerx"), false);
  assert.equal(X.strayMatch("<mark>pin</mark>", "Pinned"), false);
  assert.equal(X.strayMatch("<mark>1,000</mark>", "100"), false);
  assert.equal(X.strayMatch("<mark>Pace:</mark>", "pacing"), false);
  assert.equal(X.strayMatch("<mark>Rise</mark>", "rising"), false);
  assert.equal(X.strayMatch("<mark>ActivityOral</mark> <mark>or</mark>", "or"), false);
  assert.equal(X.strayMatch("no highlight at all", "Sicherheitsstudien"), false);
});

test("searchAll drops a stray list and falls back to the words that match", async () => {
  const page = (id, excerpt) => ({ id, score: 1, data: async () => ({ excerpt }) });
  const index = {
    gajdosik: [page("glossary", "Grant Agreement <mark>(GA)</mark>")],
    nato: [page("nato", "<mark>NATO</mark> summit")],
    "nato gajdosik": [page("glossary", "<mark>NATO</mark> <mark>(GA)</mark>")],
  };
  const search = async (q) => index[q.toLowerCase()] || [];
  assert.deepEqual((await X.searchAll(search, "Gajdosik", null)).results, []);
  const r = await X.searchAll(search, "NATO Gajdosik", null);
  assert.deepEqual(r.results.map((x) => x.id), ["nato"]);
  assert.deepEqual(r.partialWords, ["NATO"]);
});

test("settleWithin returns the fallback on rejection and on timeout", async () => {
  assert.equal(await X.settleWithin(Promise.resolve(1), 50, 0), 1);
  assert.equal(await X.settleWithin(Promise.reject(new Error("x")), 50, 0), 0);
  assert.equal(await X.settleWithin(new Promise(() => {}), 20, 0), 0);
});

const entry = (version) => async () => ({ ok: true, json: async () => ({ version }) });

test("sisterIndex searches its own instance when both versions match", async () => {
  const mod = {
    createInstance: () => ({ init: async () => {}, search: async () => ({ results: [{ id: "s1", data: async () => ({ url: "x" }) }] }) }),
  };
  const sister = X.sisterIndex(mod, "/pagefind/", "https://other.example/pagefind/", { fetch: entry("1.6.0") });
  const results = await sister.search("drones");
  assert.deepEqual(results.map((r) => r.id), ["s1"]);
  assert.deepEqual(await sister.load(results, 3), [{ url: "x" }]);
});

test("sisterIndex resolves to nothing on a version mismatch, an error or a hang", async () => {
  const hang = { createInstance: () => ({ init: () => new Promise(() => {}), search: async () => ({ results: [1] }) }) };
  const broken = { createInstance: () => ({ init: async () => { throw new Error("404"); } }) };
  const ok = { createInstance: () => ({ init: async () => {}, search: async () => ({ results: [1] }) }) };
  let fetchCount = 0;
  const mixed = async () => ({ ok: true, json: async () => ({ version: fetchCount++ ? "1.5.0" : "1.6.0" }) });
  const opts = (f) => ({ fetch: f, wait: 20 });
  assert.deepEqual(await X.sisterIndex(ok, "/p/", "https://o/p/", opts(mixed)).search("q"), []);
  assert.deepEqual(await X.sisterIndex(broken, "/p/", "https://o/p/", opts(entry("1.6.0"))).search("q"), []);
  assert.deepEqual(await X.sisterIndex(hang, "/p/", "https://o/p/", opts(entry("1.6.0"))).search("q"), []);
  const offline = async () => { throw new TypeError("Failed to fetch"); };
  assert.deepEqual(await X.sisterIndex(ok, "/p/", "https://o/p/", opts(offline)).search("q"), []);
  const slowData = [{ data: () => new Promise(() => {}) }, { data: async () => ({ url: "y" }) }];
  assert.deepEqual(await X.sisterIndex(ok, "/p/", "https://o/p/", opts(entry("1.6.0"))).load(slowData, 3), [{ url: "y" }]);
});

test("uniqueTitles keeps the first row of each title", () => {
  const rows = [{ meta: { title: "Dr A" }, url: "1" }, { meta: { title: "dr a" }, url: "2" }, { url: "3" }];
  assert.deepEqual(X.uniqueTitles(rows).map((r) => r.url), ["1", "3"]);
});

test("sisterIndex waits for a hung load once, then answers at once", async () => {
  const hang = { createInstance: () => ({ init: () => new Promise(() => {}), search: async () => ({ results: [1] }) }) };
  const sister = X.sisterIndex(hang, "/p/", "https://o/p/", { fetch: entry("1.6.0"), wait: 40 });
  await sister.search("a");
  const t0 = Date.now();
  assert.deepEqual(await sister.search("b"), []);
  assert.ok(Date.now() - t0 < 30);
});
