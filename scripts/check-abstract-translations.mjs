#!/usr/bin/env node
/**
 * Translated-abstract coverage (#1224). For every language that has a
 * src/_data/paperAbstracts<Lang>.json, fails when:
 *
 *   - an Anthology paper has an English abstract and no translation
 *     (a newly synced ESSC abstract, typically),
 *   - the English abstract changed after it was translated (its SHA-1 no
 *     longer matches `sourceHash`),
 *   - a translation is keyed to a slug no paper with an abstract carries
 *     (a renamed or removed paper), or is empty.
 *
 * Runs in i18n-drift.yml on every push and PR. To fix: translate the listed
 * abstracts (docs/i18n.md, "Paper abstracts"), then refresh the hashes with
 *   node scripts/check-abstract-translations.mjs --stamp <lang> <slug>...
 * which records the current English SHA-1 for those slugs only.
 */
import { createRequire } from "module";
import { createHash } from "crypto";
import { existsSync, readFileSync, writeFileSync } from "fs";
import { join, dirname } from "path";
import { fileURLToPath } from "url";

const require = createRequire(import.meta.url);
const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const papers = require(join(root, "src/_data/paperIndex.js")).papers.filter((p) => p.abstract && p.slug);
const english = Object.fromEntries(papers.map((p) => [p.slug, p.abstract]));
const sha = (s) => createHash("sha1").update(s, "utf8").digest("hex").slice(0, 12);
const fileOf = (lang) => join(root, "src/_data", `paperAbstracts${lang[0].toUpperCase()}${lang.slice(1)}.json`);

const args = process.argv.slice(2);
if (args[0] === "--stamp") {
  const [, lang, ...slugs] = args;
  const file = fileOf(lang);
  const data = JSON.parse(readFileSync(file, "utf8"));
  data.sourceHash = data.sourceHash || {};
  for (const slug of slugs) {
    if (!english[slug]) throw new Error(`${slug}: no paper with an English abstract`);
    if (!data.translations[slug]) throw new Error(`${slug}: no ${lang} translation to stamp`);
    data.sourceHash[slug] = sha(english[slug]);
  }
  data.sourceHash = Object.fromEntries(Object.entries(data.sourceHash).sort());
  writeFileSync(file, JSON.stringify(data, null, 2) + "\n");
  console.log(`stamped ${slugs.length} ${lang} abstract(s)`);
  process.exit(0);
}

let problems = 0;
for (const lang of ["fr", "de"]) {
  const file = fileOf(lang);
  if (!existsSync(file)) continue;
  const data = JSON.parse(readFileSync(file, "utf8"));
  const tr = data.translations || {};
  const hashes = data.sourceHash || {};
  const missing = Object.keys(english).filter((s) => !(tr[s] || "").trim());
  const stale = Object.keys(english).filter((s) => tr[s] && hashes[s] !== sha(english[s]));
  const orphan = Object.keys(tr).filter((s) => !english[s]);
  const report = (label, list) => {
    if (!list.length) return;
    problems += list.length;
    console.log(`✗ ${lang}: ${list.length} ${label}`);
    list.forEach((s) => console.log(`    ${s}`));
  };
  report("abstract(s) with no translation", missing);
  report("translation(s) whose English abstract has changed since", stale);
  report("translation(s) for a slug with no English abstract", orphan);
  if (!missing.length && !stale.length && !orphan.length) {
    console.log(`✓ ${lang}: all ${Object.keys(english).length} abstracts translated and current`);
  }
}
process.exit(problems ? 1 : 0);
