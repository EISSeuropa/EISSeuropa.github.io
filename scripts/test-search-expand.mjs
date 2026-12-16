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
