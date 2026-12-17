// Tests for the upcoming programme on the Anthology Atlas (#2527): which
// edition counts as "upcoming" in src/_data/anthologyAtlas.js. No 2027
// papers exist yet, so the cases use fixture editions and conferences.
// Run: node --test scripts/test-atlas-upcoming.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const atlas = require("../src/_data/anthologyAtlas.js");
const { upcomingEdition } = atlas;

const confs = [
  { slug: "2027", startDate: "2027-06-10", endDate: "2027-06-11" },
  { slug: "2026", startDate: "2026-06-11", endDate: "2026-06-12" },
];
const eds = (n2027) => [
  { key: "2027", label: "ESSC 2027", count: n2027 },
  { key: "2026", label: "ESSC 2026", count: 120 },
];

test("an edition with papers and a conference still ahead is upcoming", () => {
  assert.deepEqual(upcomingEdition(eds(64), confs, "2027-05-01"), {
    key: "2027", label: "ESSC 2027", count: 64, startDate: "2027-06-10", endDate: "2027-06-11",
  });
});

test("the mark holds through the last day and lifts the day after", () => {
  assert.equal(upcomingEdition(eds(64), confs, "2027-06-11").key, "2027");
  assert.equal(upcomingEdition(eds(64), confs, "2027-06-12"), null);
});

test("no papers yet means nothing upcoming", () => {
  assert.equal(upcomingEdition(eds(0), confs, "2027-05-01"), null);
  assert.equal(upcomingEdition(eds(64).slice(1), confs, "2027-05-01"), null);
});

test("past editions are never upcoming", () => {
  assert.equal(upcomingEdition(eds(0), confs, "2026-06-01").key, "2026");
  assert.equal(upcomingEdition(eds(0), confs, "2026-06-13"), null);
});

test("today's build marks nothing, and marks the right papers when it does", () => {
  if (!atlas.upcoming) {
    assert.ok(atlas.papers.every((p) => !p.upcoming));
    return;
  }
  const n = atlas.papers.filter((p) => p.upcoming).length;
  assert.equal(n, atlas.upcoming.count);
  assert.ok(atlas.papers.filter((p) => p.upcoming).every((p) => p.edition === atlas.upcoming.key));
});

test("the helper stays out of the JSON the page fetches", () => {
  assert.ok(!Object.keys(atlas).includes("upcomingEdition"));
  assert.ok(!JSON.stringify(atlas).includes("upcomingEdition"));
});
