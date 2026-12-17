// Tests for the Anthology topic search (#2523): the matching in
// src/assets/js/anthology-topic.js over the index from
// src/_data/anthologyTopics.js, with the site search's synonyms.
// Run: node --test scripts/test-anthology-topic.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const topic = require("../src/assets/js/anthology-topic.js");
const expand = require("../src/assets/js/search-expand.js");
const index = require("../src/_data/anthologyTopics.js");
const vocab = require("../src/_data/searchVocabulary.js");

const prepared = topic.prepare(JSON.parse(JSON.stringify(index)));
const matcher = expand.buildMatcher(typeof vocab === "function" ? vocab() : vocab);
const run = (q, extra) => topic.search(prepared, q, { expand, matcher, newest: 2026, ...extra });
const names = (res) => res.authors.map((a) => prepared.authors[a.i][0]);

test("a topic finds authors whose papers name it, title matches first", () => {
  const res = run("drone");
  assert.ok(res.authors.length > 3, "drone finds several authors");
  const first = res.authors[0];
  assert.match(first.papers[0][0], /drone/i, "the top author's first paper has drone in its title");
});

test("synonyms widen the search: UAV finds the drone papers", () => {
  const uav = new Set(names(run("UAV")));
  const drone = names(run("drones"));
  assert.ok(drone.filter((n) => uav.has(n)).length >= Math.min(3, drone.length));
});

test("every word must match, unless none can", () => {
  const both = run("nuclear deterrence");
  assert.equal(both.partial, false);
  both.authors.forEach((a) => a.papers.forEach((p) => assert.match(p[0] + " " + p[1] + " " + p[2].join(" "), /nuclear|deterr|nucl/i)));
  const odd = run("nuclear zzzzqx");
  assert.equal(odd.partial, true);
  assert.ok(odd.authors.length > 0);
});

test("stop words and short words are not concepts", () => {
  assert.equal(topic.concepts("the of and", expand, matcher).length, 0);
  assert.equal(run("of").authors.length, 0);
});

test("a short word matches only as a whole word", () => {
  // "war" must not match "warfare" only, nor "award".
  const res = run("war");
  res.authors.forEach((a) => a.papers.forEach((p) => {
    const text = topic.normalise(p[0] + " " + p[1]);
    assert.match(text, /(^|[^a-z])war([^a-z]|$)/);
  }));
});

test("the theme and edition filters narrow the papers", () => {
  const res = run("security", { filter: (p) => p[5] === "/2026.html" });
  res.authors.forEach((a) => a.papers.forEach((p) => assert.equal(p[5], "/2026.html")));
});

test("the index leaves out authors who opted out", () => {
  const optOut = require("../src/_data/authorPagesOptOut.json").slugs;
  const pages = new Set(index.authors.map((a) => a[2]));
  optOut.forEach((s) => assert.ok(!pages.has(`/people/${s}.html`)));
  index.papers.forEach((p) => assert.ok(p[7].length, "a paper with no author left"));
});
