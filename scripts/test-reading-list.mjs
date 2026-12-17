// Tests for reading lists (#2526): the state, share-link and export helpers
// in src/assets/js/reading-list.js, over the index from
// src/_data/readingIndex.js.
// Run: node --test scripts/test-reading-list.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const rl = require("../src/assets/js/reading-list.js");
const index = JSON.parse(JSON.stringify(require("../src/_data/readingIndex.js")));
const bySlug = require("../src/_data/citationsBySlug.js");
const paperIndex = require("../src/_data/paperIndex.js");

const slugs = Object.keys(index.papers);

function memoryStorage() {
  const m = new Map();
  return {
    getItem: (k) => (m.has(k) ? m.get(k) : null),
    setItem: (k, v) => m.set(k, String(v)),
    removeItem: (k) => m.delete(k),
    raw: m,
  };
}

test("every paper with a slug is in the index, with a unique five-character code", () => {
  const withSlug = new Set(paperIndex.papers.filter((p) => p.slug).map((p) => p.slug));
  assert.equal(slugs.length, withSlug.size);
  const codes = slugs.map((s) => index.papers[s][0]);
  assert.equal(new Set(codes).size, codes.length);
  for (const c of codes) assert.match(c, /^[0-9a-z]{5}$/);
  for (const s of slugs) assert.ok(index.papers[s][5].startsWith("/"), `${s} has a link`);
});

test("codes are stable: the same slug always gives the same code", () => {
  const { code } = require("../src/_data/readingIndex.js");
  assert.equal(code(slugs[0]), index.papers[slugs[0]][0]);
  assert.equal(code("2026-example"), code("2026-example"));
});

test("toggle, move and the stored form round-trip", () => {
  const store = memoryStorage();
  const state = rl.read(store);
  assert.deepEqual(state, { title: "", items: [] });
  rl.toggle(state, slugs[0]);
  rl.toggle(state, slugs[1]);
  rl.toggle(state, slugs[2]);
  rl.move(state, 2, -1);
  assert.deepEqual(state.items, [slugs[0], slugs[2], slugs[1]]);
  assert.equal(rl.move(state, 0, -1), false);
  state.title = "Week 3";
  rl.write(store, state);
  assert.deepEqual(rl.read(store), state);
  rl.toggle(state, slugs[2]);
  assert.deepEqual(state.items, [slugs[0], slugs[1]]);
  rl.write(store, { title: "", items: [] });
  assert.equal(store.raw.size, 0, "an empty list leaves nothing in storage");
});

test("damaged or hostile stored values come back clean", () => {
  const store = memoryStorage();
  store.setItem(rl.KEY, "{not json");
  assert.deepEqual(rl.read(store), { title: "", items: [] });
  store.setItem(rl.KEY, JSON.stringify({ title: 5, items: ["a", "a", 3, null, "b"] }));
  assert.deepEqual(rl.read(store), { title: "", items: ["a", "b"] });
  const many = Array.from({ length: rl.MAX + 10 }, (_, i) => `s${i}`);
  store.setItem(rl.KEY, JSON.stringify({ items: many }));
  assert.equal(rl.read(store).items.length, rl.MAX);
  const full = { title: "", items: many.slice(0, rl.MAX) };
  assert.equal(rl.toggle(full, "extra"), false, "a full list refuses another paper");
});

test("a share link carries codes and the name, and reads back to the same list", () => {
  const state = { title: "Nuclear deterrence & arms control", items: [slugs[3], slugs[1], slugs[7]] };
  const q = rl.shareQuery(state, index);
  assert.match(q, /^\?r=[0-9a-z]{5}\.[0-9a-z]{5}\.[0-9a-z]{5}&t=/);
  assert.ok(q.length < 80);
  const back = rl.parseShare(q, index);
  assert.deepEqual(back, { title: state.title, items: state.items, missing: 0 });
});

test("a share link with unknown or repeated codes keeps what it can", () => {
  const c = index.papers[slugs[0]][0];
  const back = rl.parseShare(`?r=${c}.zzzzz.${c.toUpperCase()}..`, index);
  assert.deepEqual(back.items, [slugs[0]]);
  assert.equal(back.missing, 1);
  assert.equal(rl.parseShare("?view=papers", index), null);
});

test("merge adds only the papers not already listed", () => {
  const state = { title: "", items: [slugs[0]] };
  assert.equal(rl.merge(state, [slugs[0], slugs[1]]), 1);
  assert.deepEqual(state.items, [slugs[0], slugs[1]]);
});

test("exports join the citations in list order", () => {
  const list = [slugs[1], slugs[0]];
  const bib = rl.exportText(list, bySlug, "bib");
  assert.equal(bib.count, 2);
  assert.ok(bib.text.indexOf(`eiss-${slugs[1]}`) < bib.text.indexOf(`eiss-${slugs[0]}`));
  assert.match(bib.text, /\}\n\n@/);
  const ris = rl.exportText(list, bySlug, "ris");
  assert.equal((ris.text.match(/^TY {2}- /gm) || []).length, 2);
  for (const s of slugs) assert.ok(bySlug[s], `${s} has a citation`);
});

test("file names come from the list name", () => {
  assert.equal(rl.fileName("Séminaire : dissuasion, semaine 3", "bib"), "seminaire-dissuasion-semaine-3.bib");
  assert.equal(rl.fileName("", "ris"), "eiss-reading-list.ris");
});
