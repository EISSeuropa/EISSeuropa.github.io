#!/usr/bin/env node
/**
 * Build-sanity guard. Catches the class of bug that the link checker and
 * Eleventy build both miss, and that bit /2026's programme-PDF buttons
 * (issues #478, #479):
 *
 *   1. Duplicate keys in an object literal in src/_data/*.js. JavaScript
 *      silently keeps the last duplicate, so a key declared twice (e.g.
 *      `programmePdf` as both an object and a string) drops one value
 *      with no error anywhere. Parsed with acorn (already a locked dep).
 *
 *   2. Empty or junk href / src attributes in the built _site/. An
 *      `href=""` looks like a link but only reloads the page ("reactive
 *      but not clickable"); a literal `undefined` / `[object Object]`
 *      in an attribute means a template read a missing or wrong-typed
 *      value. The link checker treats an empty href as a no-op, not a
 *      broken link, so it slips through.
 *
 *   3. Scheme-less profile links in src/_data/board.json. The board card
 *      template renders `links.*` straight into href, so a value without
 *      a URL scheme (a bare domain, or a bare ORCID iD) resolves as a
 *      path on eiss-europa.com and 404s (#522). The .eleventy.js
 *      `extLink` filter and sync-board.py both normalise these, but this
 *      asserts the stored data is already clean so a hand-edit can't
 *      lean silently on the render-time backstop.
 *
 *   4. Classes referenced in built markup with no matching selector in
 *      site.css (#241 / §14: the search modal and press kit both shipped
 *      with complete markup and zero styles, twice).
 *
 *   5. Cross-block class collisions in site.css (#241): a class styled as
 *      the selector subject in two different component sections, using
 *      the file's `/* ---------- name ---------- *\/` section headers for
 *      attribution. This is the failure mode that broke the live /2026
 *      programme grid in production when the /2021 archive block reused
 *      `.programme-slot` (#231 -> #239). See checkCssCollisions() below.
 *
 * Exit 0 when clean, 1 (with a report) on any finding. Run after the
 * build so _site/ exists; the data-key + board-link + CSS checks work
 * without a build.
 *
 * Usage: node scripts/check-build-sanity.mjs
 */
import { readFileSync, readdirSync, existsSync, statSync } from "node:fs";
import { join } from "node:path";
import * as acorn from "acorn";

const problems = [];
const lineOf = (src, idx) => src.slice(0, idx).split("\n").length;

// ── 1. Duplicate object keys in src/_data/*.js ──────────────────────────
function checkDataKeys() {
  const dir = "src/_data";
  if (!existsSync(dir)) return;
  for (const f of readdirSync(dir).filter((n) => n.endsWith(".js"))) {
    const file = join(dir, f);
    const src = readFileSync(file, "utf8");
    let ast;
    try {
      ast = acorn.parse(src, { ecmaVersion: "latest", sourceType: "module" });
    } catch (e) {
      problems.push(`${file}: could not parse (${e.message})`);
      continue;
    }
    const walk = (node) => {
      if (!node || typeof node !== "object") return;
      if (node.type === "ObjectExpression") {
        const seen = new Map();
        for (const p of node.properties) {
          if (p.type !== "Property" || p.computed) continue;
          const key = p.key.name ?? p.key.value;
          if (seen.has(key)) {
            problems.push(
              `${file}:${lineOf(src, p.start)}: duplicate key "${key}" ` +
                `(first defined on line ${lineOf(src, seen.get(key))}) — ` +
                `JS keeps only the last, silently dropping a value`
            );
          } else {
            seen.set(key, p.start);
          }
        }
      }
      for (const k in node) {
        const v = node[k];
        if (Array.isArray(v)) v.forEach(walk);
        else if (v && typeof v === "object" && v.type) walk(v);
      }
    };
    walk(ast);
  }
}

// ── 2. Empty / junk href|src in built HTML ──────────────────────────────
function htmlFiles(dir, out = []) {
  if (!existsSync(dir)) return out;
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    const s = statSync(p);
    if (s.isDirectory()) htmlFiles(p, out);
    else if (name.endsWith(".html")) out.push(p);
  }
  return out;
}

function checkBuiltHtml() {
  const files = htmlFiles("_site");
  if (!files.length) {
    console.warn("note: _site/ not found — skipping built-HTML checks (run `npm run build` first)");
    return;
  }
  // Empty href/src, and literal undefined / null / [object Object] / NaN
  // landing in a URL-ish attribute. None of these is ever legitimate.
  const empty = /\s(href|src)=""/g;
  const junk = /\s(href|src|srcset|poster|action|content)="(undefined|null|NaN|\[object Object\])"/g;
  const objObj = /\[object Object\]/g;
  for (const file of files) {
    const txt = readFileSync(file, "utf8");
    const rel = file.replace(/^_site\//, "");
    for (const m of txt.matchAll(empty)) problems.push(`${rel}:${lineOf(txt, m.index)}: empty ${m[1]}="" (looks interactive, does nothing)`);
    for (const m of txt.matchAll(junk)) problems.push(`${rel}:${lineOf(txt, m.index)}: ${m[1]}="${m[2]}" (template read a missing/wrong-typed value)`);
    for (const m of txt.matchAll(objObj)) problems.push(`${rel}:${lineOf(txt, m.index)}: "[object Object]" in output (an object rendered where a string was expected)`);
  }
}

// ── 3. Scheme-less profile links in src/_data/board.json ────────────────
function checkBoardLinks() {
  const file = "src/_data/board.json";
  if (!existsSync(file)) return;
  let data;
  try {
    data = JSON.parse(readFileSync(file, "utf8"));
  } catch (e) {
    problems.push(`${file}: could not parse (${e.message})`);
    return;
  }
  const entries = [...(data.members ?? []), ...(data.support ?? [])];
  for (const p of entries) {
    const links = p.links;
    if (!links || typeof links !== "object") continue;
    for (const [key, value] of Object.entries(links)) {
      // publicEmail is rendered as mailto: — not a URL with a scheme.
      if (key === "publicEmail") continue;
      if (typeof value !== "string" || !value) continue;
      if (!/^(https?:)?\/\//.test(value)) {
        problems.push(
          `${file}: ${p.name ?? "?"} → links.${key} = "${value}" is missing a ` +
            `URL scheme; it would render as a relative path and 404 ` +
            `(use https://… , or for orcid the full https://orcid.org/<id>)`
        );
      }
    }
  }
}

// ── 4. Classes referenced in built markup but defined nowhere in CSS ────
// The §14 failure mode: a whole feature ships with complete markup and
// not one of its classes in site.css (the unstyled search modal and
// press-kit, plus the NetSec .grid-2). Scans the modernised built pages
// (legacy passthroughs keep their own bundled styles) and asserts every
// class token has a `.class` selector in src/assets/css/site.css.
// Scanning _site/ rather than the .njk sources means Nunjucks-composed
// names (e.g. programme-slot-room--c3) arrive fully resolved.
function checkUndefinedClasses() {
  const cssFile = "src/assets/css/site.css";
  if (!existsSync(cssFile)) return;
  const files = htmlFiles("_site");
  if (!files.length) return; // checkBuiltHtml already warned

  const css = readFileSync(cssFile, "utf8").replace(/\/\*[\s\S]*?\*\//g, "");
  const defined = new Set();
  for (const m of css.matchAll(/\.([A-Za-z_][\w-]*)/g)) defined.add(m[1]);

  // Classes referenced from the site JS (querySelector hooks, classList
  // toggles, composed names). A class the JS knows about is intentional
  // even when no selector styles it directly.
  let jsBlob = "";
  const jsDir = "src/assets/js";
  if (existsSync(jsDir)) {
    for (const f of readdirSync(jsDir).filter((n) => n.endsWith(".js"))) {
      jsBlob += readFileSync(join(jsDir, f), "utf8");
    }
  }

  // Classes that legitimately appear in markup with no selector of their
  // own. Keep this list short; a new entry needs a one-line justification.
  const allow = new Set([
    "pagefind-ignore", // consumed by the Pagefind indexer, not CSS
    "hero-watch-live", // semantic marker on a .btn; only its __dot child is styled
    "press-copy", // wrapper around the styled .press-copy-* children
    "person-role-primary", // sync-pipeline semantic marker inside .person-role
    "notfound-search", // wrapper around the styled .search-* form on /404
  ]);

  const isKnown = (cls) => {
    if (defined.has(cls) || allow.has(cls)) return true;
    if (jsBlob.includes(cls)) return true; // JS hook
    // An unstyled variant or element of a styled BEM-ish family
    // (programme-slot--plenary, countdown__text): fine when the family
    // base carries the styles.
    const base = cls.split(/--|__/)[0];
    if (base !== cls && defined.has(base)) return true;
    // A bare namespace token whose family is styled (class="section
    // programme" where .programme-grid etc. carry the styles): treat a
    // token as known when site.css defines any `.token-` descendant.
    if (css.includes(`.${cls}-`)) return true;
    return false;
  };

  const seen = new Map(); // class -> first "file:line"
  for (const file of files) {
    let txt = readFileSync(file, "utf8");
    if (!txt.includes('class="site-header"')) continue; // legacy passthrough
    const rel = file.replace(/^_site\//, "");
    // Inline SVG internals style themselves (presentation attributes,
    // currentColor); their classes are not site.css's job.
    txt = txt.replace(/<svg[\s\S]*?<\/svg>/g, "");
    for (const m of txt.matchAll(/\sclass="([^"]*)"/g)) {
      for (const cls of m[1].split(/\s+/)) {
        if (!cls || !/^[A-Za-z_][\w-]*$/.test(cls)) continue;
        if (isKnown(cls) || seen.has(cls)) continue;
        seen.set(cls, `${rel}:${lineOf(txt, m.index)}`);
      }
    }
  }
  for (const [cls, where] of [...seen].sort()) {
    problems.push(`${where}: class "${cls}" is not defined in site.css (markup shipped without styles? — §14 / #241)`);
  }
}

// ── 5. Cross-block CSS class collisions in site.css (#241) ──────────────
// site.css is one ~7000-line global stylesheet with no scoping, so two
// unrelated components can silently fight over the same class name — the
// last selector in the file wins the cascade. This shipped once: PR #231's
// /2021 archive block redefined `.programme-slot`/`.programme-day`, the
// names the live /2026 programme grid already owned, and broke the live
// grid in production (fixed in #239). CLAUDE.md §15 is the convention (one
// class prefix per component); this is the enforcement half.
//
// site.css is already organised into ~55 component sections delimited by
// `/* ---------- name ---------- */` (and a few `/* ==== */` banner)
// comments, so this reuses that structure for attribution rather than
// requiring new metadata: a class is a collision only when it is the
// *subject* (rightmost compound) of a selector in two or more DIFFERENT
// sections. A naive "same class defined twice anywhere" detector flags
// ~105 classes on this stylesheet, almost all legitimate dark-mode /
// responsive / print / variant repeats within one component's own section.
function checkCssCollisions() {
  const cssFile = "src/assets/css/site.css";
  if (!existsSync(cssFile)) return;
  const raw = readFileSync(cssFile, "utf8");

  // Section headers: `/* ---------- name ---------- */`, `/* ==== ... ==== */`,
  // or `/* ──── ... */` (box-drawing, used for sub-sections within a larger
  // umbrella section, e.g. "People hovercards"), possibly multi-line. The
  // first line (minus comment markers and rule characters) is the section
  // name used for attribution.
  const headerRe = /\/\*\s*[-=─]{3,}[\s\S]*?\*\//g;
  const sections = []; // { name, headerEnd }
  for (const m of raw.matchAll(headerRe)) {
    const lines = m[0].split("\n");
    let name = lines[0].replace(/^\/\*+[-=─\s]*/, "").replace(/[-=─\s]+\*?\/?$/, "").trim();
    // The box-drawing (───) style puts the rule on its own line, with the
    // section name starting on the next line — fall back to it.
    if (!name && lines[1]) name = lines[1].replace(/^\s*/, "").split(/[.(]/)[0].trim();
    if (!name) continue; // a bare `/* ---- */` rule (design-token sub-divider), not a section
    sections.push({ name, headerEnd: m.index + m[0].length });
  }
  const sectionOf = (idx) => {
    let name = "(preamble)";
    for (const s of sections) {
      if (s.headerEnd <= idx) name = s.name;
      else break;
    }
    return name;
  };

  // Override-sweep sections deliberately restyle other components' classes
  // wholesale and are never the "owner" of a class for collision purposes.
  // Identified empirically by reading every candidate this check flagged.
  const sweepSections = new Set([
    "print stylesheet", // forces light theme + strips chrome across every component for paper
    "Mobile tap-target + layout floors", // lifts touch targets across every component at <=480px
    "reset / base", // global element reset + cross-cutting a11y focus ring (a:focus-visible, button:focus-visible, .btn:focus-visible together)
    "scroll-driven hero + header treatments", // animation-only: adds a scroll-linked animation to .hero-bg/.site-header/.nav, no property collides with their base definitions
    "/board — mobile compact card layout", // documented <=36rem responsive collapse of the shared person-card component (see its own header comment)
    "/board — EISS community alumni", // documented alumni-register variant of the shared person-card component (see its own header comment)
  ]);

  // Residual legitimate cross-section reuse on the current stylesheet.
  // Each entry needs a one-line reason; investigate before adding one.
  const knownException = new Set([
    "btn:structured grids (programmes, who-are-you)", // `.btn.stretched-link:active` — a compound state variant on the shared .btn, not a redefinition
    // (#1092 cleared the rest: the rules were relocated into their owning
    // sections and the dead /outputs block deleted.)
  ]);

  // Blank out comments (preserving offsets/line numbers) so brace-depth
  // tracking and selector text never see comment content.
  const src = raw.replace(/\/\*[\s\S]*?\*\//g, (m) => " ".repeat(m.length));
  const lineOf = (idx) => raw.slice(0, idx).split("\n").length;

  const splitTopLevel = (str, sep) => {
    const out = [];
    let depth = 0, cur = "";
    for (const ch of str) {
      if (ch === "(" || ch === "[") depth++;
      else if (ch === ")" || ch === "]") depth--;
      if (ch === sep && depth === 0) { out.push(cur); cur = ""; }
      else cur += ch;
    }
    out.push(cur);
    return out;
  };
  // The subject of a selector is its rightmost compound (after the last
  // combinator outside parens) — the element/class actually being styled,
  // as opposed to an ancestor scoping it (`.foo .bar` styles `.bar`).
  // Also reports whether an ancestor combinator was present: `.foo .bar`
  // (scoped == true) is a legitimate contextual extension of `.bar` from
  // wherever `.foo` lives — CLAUDE.md §15's "reuse another component's base
  // class only when you genuinely mean to extend it" — not a competing
  // definition. Only an UNSCOPED rule (bare `.bar { }`, or a same-element
  // compound like `.bar.baz { }`) makes a real ownership claim; that's what
  // the #231 regression looked like (`.programme-slot { color: red }`
  // landing bare in the wrong section).
  const rightmostCompound = (sel) => {
    let depth = 0, splitAt = -1;
    for (let i = sel.length - 1; i >= 0; i--) {
      const ch = sel[i];
      if (ch === ")") depth++;
      else if (ch === "(") depth--;
      if (depth === 0 && /[\s>+~]/.test(ch)) { splitAt = i; break; }
    }
    return { compound: splitAt === -1 ? sel : sel.slice(splitAt + 1), scoped: splitAt !== -1 };
  };

  // owner: class -> Map(sectionName -> first line number)
  const owners = new Map();
  let i = 0, selectorStart = 0;
  const atRuleStack = [];
  while (i < src.length) {
    const ch = src[i];
    if (ch === "{") {
      const sel = src.slice(selectorStart, i).trim();
      // Attribute by where the selector TEXT starts, not selectorStart
      // (which includes trailing whitespace/blanked comments from the
      // previous rule) — a comment sitting right before a rule would
      // otherwise misattribute that rule to the section above the comment.
      const selOffset = src.slice(selectorStart, i).search(/\S/);
      const selIdx = selOffset === -1 ? selectorStart : selectorStart + selOffset;
      if (sel.startsWith("@")) {
        atRuleStack.push(sel.match(/^@([a-zA-Z-]+)/)?.[1] ?? "");
      } else {
        atRuleStack.push(null);
        const inSkipBody = atRuleStack.slice(0, -1).some((a) => a === "keyframes" || a === "-webkit-keyframes" || a === "font-face");
        if (!inSkipBody && sel) {
          const section = sectionOf(selIdx);
          for (const part of splitTopLevel(sel, ",")) {
            const { compound, scoped } = rightmostCompound(part.trim());
            if (scoped) continue; // contextual extension, not an ownership claim
            for (const m of compound.matchAll(/\.([A-Za-z0-9_-]+)/g)) {
              const cls = m[1];
              if (!owners.has(cls)) owners.set(cls, new Map());
              const bySection = owners.get(cls);
              if (!bySection.has(section)) bySection.set(section, lineOf(selIdx));
            }
          }
        }
      }
      i++;
      selectorStart = i;
      continue;
    } else if (ch === "}") {
      atRuleStack.pop();
      i++;
      selectorStart = i;
      continue;
    }
    i++;
  }

  for (const [cls, bySection] of owners) {
    const realOwners = [...bySection.entries()].filter(([name]) => !sweepSections.has(name));
    if (realOwners.length < 2) continue;
    const flagged = realOwners.filter(([name]) => !knownException.has(`${cls}:${name}`));
    if (flagged.length < 2) continue;
    const where = flagged.map(([name, line]) => `"${name}" (line ${line})`).join(" and ");
    problems.push(
      `${cssFile}: .${cls} is styled as the subject of a selector in two different sections: ${where} — ` +
        `each component should own a unique class prefix (CLAUDE.md §15); confirm this isn't a #231-class collision`
    );
  }
}

// ── 6. People hovercard index present, non-empty, and resolvable ────────
// The site-wide hovercard (src/assets/js/people-hovercards.js) fetches
// /data/people-index.json at runtime; if that file goes missing or empty,
// every name silently loses its card with no build error. And each entry's
// `url` must point at a real built profile page, or the card's "View
// profile" link 404s. Both the index (peopleIndex.js) and the profile pages
// (profilePages.js) derive from boardSorted, so this asserts the two stay in
// lockstep across any board.json edit.
function checkPeopleIndex() {
  const file = "_site/data/people-index.json";
  if (!existsSync(file)) {
    // Only a problem if a build actually ran; otherwise checkBuiltHtml warned.
    if (htmlFiles("_site").length) {
      problems.push(`${file}: missing — the people hovercard index was not built`);
    }
    return;
  }
  let data;
  try {
    data = JSON.parse(readFileSync(file, "utf8"));
  } catch (e) {
    problems.push(`${file}: could not parse (${e.message})`);
    return;
  }
  if (!Array.isArray(data.people) || data.people.length === 0) {
    problems.push(`${file}: no people in the hovercard index — every name would silently lose its card`);
    return;
  }
  for (const p of data.people) {
    if (!p.detect || !p.slug || !p.url) {
      problems.push(`${file}: entry ${JSON.stringify(p.name || p.slug || "?")} is missing detect/slug/url`);
      continue;
    }
    const page = join("_site", p.url.replace(/^\//, ""));
    if (!existsSync(page)) {
      problems.push(
        `${file}: ${p.name || p.detect} → ${p.url} has no built profile page ` +
          `(hovercard "View profile" would 404 — peopleIndex.js and profilePages.js out of sync)`
      );
    }
  }
}

// Theme spread (#1186). Themes are now derived from abstract prose as well
// as the panel title, which is a keyword heuristic: widening one pattern can
// silently make its hub swallow the corpus, or a lost abstract pass can
// silently collapse every paper back to one theme. Neither breaks the build,
// both wreck the Atlas and the theme filter, so assert the shape here.
const THEME_MAX_SHARE = 0.25; // no single theme may tag more than a quarter
const THEME_AVG_MIN = 1.05;   // below this, abstract derivation isn't running
const THEME_AVG_MAX = 2.5;    // above this, patterns have gone to tag soup
function checkThemeSpread() {
  const file = "_site/data/anthology-atlas.json";
  if (!existsSync(file)) {
    if (htmlFiles("_site").length) problems.push(`${file}: missing — the Atlas data was not built`);
    return;
  }
  let data;
  try {
    data = JSON.parse(readFileSync(file, "utf8"));
  } catch (e) {
    problems.push(`${file}: could not parse (${e.message})`);
    return;
  }
  const papers = data.papers || [];
  if (!papers.length) {
    problems.push(`${file}: no papers in the Atlas projection`);
    return;
  }
  const counts = new Map();
  let total = 0;
  for (const p of papers) {
    for (const t of p.themes || []) counts.set(t, (counts.get(t) || 0) + 1);
    total += (p.themes || []).length;
  }
  for (const [name, n] of counts) {
    const share = n / papers.length;
    if (share > THEME_MAX_SHARE) {
      problems.push(
        `theme "${name}" tags ${n} of ${papers.length} papers (${Math.round(share * 100)}%, ` +
          `limit ${THEME_MAX_SHARE * 100}%) — a THEME_MATCH or ABSTRACT_OVERRIDE pattern in ` +
          `paperIndex.js is matching ambient vocabulary rather than subject matter`
      );
    }
  }
  const avg = total / papers.length;
  if (avg < THEME_AVG_MIN || avg > THEME_AVG_MAX) {
    problems.push(
      `average themes per paper is ${avg.toFixed(2)}, outside ${THEME_AVG_MIN}-${THEME_AVG_MAX} — ` +
        (avg < THEME_AVG_MIN
          ? "abstract-derived themes (#1186) look to have stopped applying"
          : "theme patterns have widened into tag soup")
    );
  }
}

// ---------------------------------------------------------------------------
// The theme patterns agree across their two copies (#1577).
//
// The seventeen theme patterns live twice, on purpose: THEME_RULES in
// corpus.js and THEME_MATCH in paperIndex.js, which must not depend on
// corpus.js for this (see the comment above THEME_MATCH). They are meant to be
// identical, and nothing enforces it. A widening applied to one and not the
// other leaves the Anthology by-paper filter and the Atlas tagging the same
// paper differently, with no build, gate or test saying so. It nearly happened
// in #1570, which had to edit both by hand.
//
// ABSTRACT_OVERRIDE, the third copy, is DELIBERATELY narrower for three themes
// and is not compared here. See the ambient-vocabulary reasoning above it.
//
// Read out of the source rather than imported: exporting the tables would put
// regexes into the data cascade, and from there into the published JSON
// exports, for the benefit of a check.
const THEME_COUNT = 17;
function checkThemeRuleDrift() {
  const read = (f) => {
    try {
      return readFileSync(f, "utf8");
    } catch (e) {
      problems.push(`${f}: could not read (${e.message})`);
      return null;
    }
  };
  const corpusSrc = read("src/_data/corpus.js");
  const indexSrc = read("src/_data/paperIndex.js");
  if (!corpusSrc || !indexSrc) return;

  // THEME_RULES: { key: "...", label: { en: "..." }, re: /.../i }
  const rules = new Map();
  for (const m of corpusSrc.matchAll(
    /key:\s*"([^"]+)",[\s\S]*?en:\s*"([^"]+)"[\s\S]*?re:\s*(\/[\s\S]*?\/i),/g
  )) {
    rules.set(m[2], { key: m[1], source: m[3] });
  }
  // THEME_MATCH: ["Name", /.../i],
  const match = new Map();
  for (const m of indexSrc.matchAll(/\["([^"]+)",\s*(\/[\s\S]*?\/i)\],/g)) {
    match.set(m[1], m[2]);
  }

  // A reformat that defeats the extraction must fail loudly rather than pass
  // with nothing to compare.
  if (rules.size !== THEME_COUNT || match.size !== THEME_COUNT) {
    problems.push(
      `theme patterns: read ${rules.size} from THEME_RULES and ${match.size} from THEME_MATCH, ` +
        `expected ${THEME_COUNT} each — the tables were reformatted and this check can no longer ` +
        "read them, so update the patterns in checkThemeRuleDrift()"
    );
    return;
  }

  for (const [name, rule] of rules) {
    const other = match.get(name);
    if (other === undefined) {
      problems.push(
        `theme "${name}" (${rule.key}) is in corpus.js THEME_RULES and missing from ` +
          "paperIndex.js THEME_MATCH — the Atlas and the by-paper filter would tag differently"
      );
    } else if (other !== rule.source) {
      problems.push(
        `theme "${name}" (${rule.key}) has drifted between its two copies. ` +
          `corpus.js: ${rule.source}  paperIndex.js: ${other}. ` +
          "Widening a pattern is a two-file edit (three, if the prose side should move too)"
      );
    }
  }
  for (const name of match.keys()) {
    if (!rules.has(name)) {
      problems.push(
        `theme "${name}" is in paperIndex.js THEME_MATCH and missing from corpus.js THEME_RULES, ` +
          "so it has no key, no labels and no entry in the published vocabulary"
      );
    }
  }
}

// ---------------------------------------------------------------------------
// Every paper page is in the sitemap (#1293).
//
// This failed silently for months. Eleventy adds only a paginated template's
// FIRST page to collections.all, which is what sitemap.xml.njk walks, so 314 of
// the 315 paper pages were absent from the sitemap the site submits to search
// engines, while the build stayed green and the pages themselves were perfect.
// A count comparison is the cheapest thing that would have caught it.
function checkSitemapCoverage() {
  const sitemap = join("_site", "sitemap.xml");
  if (!existsSync(sitemap)) {
    problems.push("_site/sitemap.xml: missing — the sitemap was not built");
    return;
  }
  const xml = readFileSync(sitemap, "utf8");
  // The author pages (/people/, #2522) are paginated the same way.
  for (const [dir, what] of [["papers", "paper"], ["people", "author"]]) {
    const pagesDir = join("_site", dir);
    if (!existsSync(pagesDir)) continue;
    const onDisk = readdirSync(pagesDir).filter((f) => f.endsWith(".html")).length;
    const inSitemap = (xml.match(new RegExp(`<loc>[^<]*\\/${dir}\\/[^<]*\\.html<\\/loc>`, "g")) || []).length;
    if (onDisk !== inSitemap) {
      problems.push(
        `sitemap.xml lists ${inSitemap} of the ${onDisk} ${what} pages on disk. ` +
          "A paginated template needs `addAllPagesToCollections: true` or only its first page reaches collections.all (#1293)."
      );
    }
  }
  // <lastmod> coverage (#620). Not asserted as "all URLs", because a shallow
  // clone legitimately produces none: CI checks out at depth 1 outside the
  // deploy job, and the filter omits rather than stamping every page with the
  // checkout date. What IS asserted is that the dates are not all identical
  // when there are any, which is the shape that mistake takes.
  const stamps = xml.match(/<lastmod>([^<]+)<\/lastmod>/g) || [];
  if (stamps.length > 20 && new Set(stamps).size === 1) {
    problems.push(
      `sitemap.xml gives all ${stamps.length} dated URLs the same <lastmod> ${stamps[0]}. ` +
        "That is what a shallow clone looks like; the git filter should have omitted them instead (#620)."
    );
  }

  // Citation files and feeds are endpoints, not pages, and must never appear.
  for (const ext of [".bib", ".ris"]) {
    const leaked = (xml.match(new RegExp(`<loc>[^<]*\\${ext}</loc>`, "g")) || []).length;
    if (leaked) problems.push(`sitemap.xml lists ${leaked} ${ext} file(s); citation files are not pages`);
  }
  if (/<loc>[^<]*\/feeds\//.test(xml)) problems.push("sitemap.xml lists an Atom feed; a subscription endpoint is not a page");
}

// ---------------------------------------------------------------------------
// No Finder / iCloud duplicate files in the build input.
//
// `Documents` is iCloud-synced, and iCloud silently produces "name 2.ext"
// copies of files being edited. 41 appeared during one session on this repo.
// .gitignore pins `* [0-9].*` so they never reach git, but ELEVENTY DOES NOT
// APPLY THAT PATTERN: it built every duplicate, emitting 22 Atlas theme pages
// instead of 17 and 1065 .bib files instead of 315. The output is wrong in a
// way that makes local verification untrustworthy, which is what rule §14
// leans on. .eleventyignore now excludes them too; this check is the alarm, so
// a stray copy is a loud failure rather than a silently doubled build.
const DUP_RE = / \d+\.[A-Za-z0-9]+$/;
function checkNoDuplicateInputs() {
  const roots = ["src", "scripts"];
  const found = [];
  const walk = (dir) => {
    for (const e of readdirSync(dir, { withFileTypes: true })) {
      const full = join(dir, e.name);
      if (e.isDirectory()) walk(full);
      else if (DUP_RE.test(e.name)) found.push(full);
    }
  };
  for (const r of roots) if (existsSync(r)) walk(r);
  if (found.length) {
    problems.push(
      `${found.length} Finder/iCloud duplicate file(s) in the build input — Eleventy builds these, so the output is doubled. ` +
        `Delete them: ${found.slice(0, 3).join(", ")}${found.length > 3 ? ", …" : ""}`
    );
  }
}

// ---------------------------------------------------------------------------
// No double-escaped titles or meta tags (#2159).
//
// eleventyComputed output is autoescaped, and base.njk escapes the value again
// when it prints it, so a computed title without `| safe` reaches the page as
// "&amp;#39;". 42 paper pages showed "Government&#39;s" in the browser tab and
// in every link preview until #2154. It appears only for text with an
// apostrophe, a quotation mark or an ampersand, so a sample of pages misses it.
function checkDoubleEscapedMeta() {
  const files = htmlFiles("_site");
  if (!files.length) return;
  const bad = /&amp;(#\d+|#x[0-9a-f]+|quot|amp|lt|gt|apos);/i;
  const hits = [];
  for (const f of files) {
    const head = readFileSync(f, "utf8").split("</head>")[0];
    const tags = [
      ...head.matchAll(/<title>[^<]*<\/title>/g),
      ...head.matchAll(/<meta\s[^>]*content="[^"]*"[^>]*>/g),
    ];
    for (const [tag] of tags) {
      if (bad.test(tag)) {
        hits.push(`${f.replace(/^_site\//, "")}: ${tag.slice(0, 120)}`);
        break;
      }
    }
  }
  if (hits.length) {
    problems.push(
      `${hits.length} page(s) with a double-escaped <title> or <meta> tag. A computed title or description ` +
        `needs \`| safe\`, since base.njk escapes it again: ${hits.slice(0, 3).join(" | ")}` +
        `${hits.length > 3 ? ` (+${hits.length - 3})` : ""}`
    );
  }
}

// ---------------------------------------------------------------------------
// No orphaned share cards (#474 follow-up).
//
// docs/new-conference.md tells the maintainer to delete a year's <year>-meta.*
// files when the edition rolls over, and says an orphan check will flag it if
// they forget. No such check existed, which is how 2022-meta.jpg and
// 2023-meta.jpg sat unreferenced.
//
// "Referenced" is read from the BUILT og:image tags, not from metaImage in the
// templates. Several pages compute it (atlas-theme.njk builds the filename from
// the theme slug), so a literal-filename grep over src/ reports seventeen real
// cards as orphans. The built HTML has every reference already resolved, which
// is what the question actually is.
function checkOrphanShareCards() {
  const dir = join("src", "assets", "images");
  if (!existsSync(dir)) return;
  const files = htmlFiles("_site");
  if (!files.length) return; // no build to read; other checks already warn
  const referenced = new Set();
  for (const f of files) {
    // The path under /assets/images/, so the per-paper cards in papers/ (#2156)
    // are looked up where they are.
    for (const m of readFileSync(f, "utf8").matchAll(/og:image"\s+content="[^"]*\/assets\/images\/([^"]+\.jpg)"/g)) {
      referenced.add(m[1]);
    }
  }
  const onDisk = new Set(readdirSync(dir));
  const orphans = [...onDisk]
    .filter((f) => /-meta(\.[a-z]{2})?\.jpg$/.test(f))
    .filter((f) => !referenced.has(f));
  if (orphans.length) {
    problems.push(
      `${orphans.length} share card(s) that no built page points at: ${orphans.slice(0, 6).join(", ")}` +
        `${orphans.length > 6 ? `, … (+${orphans.length - 6})` : ""}. ` +
        "Delete them, or wire a page's metaImage to them (docs/new-conference.md, rollover step)."
    );
  }

  // The other direction, and the one that actually reached production: a page
  // pointing at a card that was never made. base.njk rewrites `-meta.jpg` to
  // `-meta.<lang>.jpg` on every non-English page without checking the file is
  // there, so publishing the Atlas in French and German (#1495) gave 36 pages
  // an og:image that 404s. Nothing saw it: the link checker reads links, not
  // meta tags, and a preview crawler is the first thing to notice, by which
  // point the link is out in the world looking broken.
  const missing = [...referenced].filter((f) => !existsSync(join(dir, f)));
  if (missing.length) {
    problems.push(
      `${missing.length} page(s) advertise a share card that does not exist: ${missing.slice(0, 6).join(", ")}` +
        `${missing.length > 6 ? `, … (+${missing.length - 6})` : ""}. ` +
        "Generate them with scripts/make-share-cards.py, or point the page's metaImage at a card that is there. " +
        "Remember base.njk appends the locale to metaImage on FR/DE pages."
    );
  }
}

// Corpus citation metadata on the Anthology pages (§14: the failure is silent
// and invisible in the browser). A reference manager saving /anthology.html
// should record the deposited dataset. Zotero picks the item type from, in
// order: a type-forcing Highwire tag, eprints.type, og:type, DC.type. og:type
// is "website" sitewide, so the dataset typing rests on eprints.type being
// present and on no forcing tag appearing. Adding, say, citation_journal_title
// to that head block would retype every save as a journal article with a green
// build and no visible change. This asserts both halves.
// The Anthology in three locales, plus every Atlas surface (#1490): the map is
// a view of the same deposited dataset, so a save of it should record the
// dataset too. The theme pages are globbed rather than listed, so a new theme
// joins the gate on its own.
const CORPUS_META_PAGES = [
  "anthology.html",
  "anthology.fr.html",
  "anthology.de.html",
  "anthology-atlas.html",
  ...(existsSync(join("_site", "anthology-atlas", "theme"))
    ? readdirSync(join("_site", "anthology-atlas", "theme"))
        .filter((f) => f.endsWith(".html"))
        .map((f) => join("anthology-atlas", "theme", f))
    : []),
];
const CORPUS_META_REQUIRED = [
  "citation_title",
  "citation_author",
  "citation_publication_date",
  "citation_doi",
  "citation_public_url",
];
const CORPUS_META_FORBIDDEN = [
  "citation_journal_title",
  "citation_conference_title",
  "citation_conference",
  "citation_technical_report_institution",
  "citation_book_title",
  "citation_inbook_title",
  "citation_dissertation_institution",
];
function checkCorpusCitationMeta() {
  for (const name of CORPUS_META_PAGES) {
    const f = join("_site", name);
    if (!existsSync(f)) continue; // no build to read; other checks already warn
    const html = readFileSync(f, "utf8");
    const has = (tag) => html.includes(`<meta name="${tag}" content=`);
    const missing = CORPUS_META_REQUIRED.filter((tag) => !has(tag));
    if (missing.length) {
      problems.push(
        `/${name} is missing corpus citation metadata: ${missing.join(", ")}. ` +
          "Set `corpusMeta: true` in its front matter (src/_layouts/base.njk emits the block)."
      );
    }
    if (!html.includes('<meta name="eprints.type" content="dataset">')) {
      problems.push(
        `/${name} has no \`eprints.type\` dataset tag, so Zotero will file a save of it as a web page ` +
          "rather than a dataset (og:type=website outranks DC.type). See the block in src/_layouts/base.njk."
      );
    }
    const forcing = CORPUS_META_FORBIDDEN.filter((tag) => has(tag));
    if (forcing.length) {
      problems.push(
        `/${name} emits ${forcing.join(", ")}, which overrides the dataset item type on save. ` +
          "Drop the tag, or retype the deposit deliberately in src/_data/site.js + base.njk."
      );
    }
  }
}

// ---------------------------------------------------------------------------
// npm overrides that upstream has made redundant (#1976).
//
// Each entry is a parent package, the child the override pins and the
// patched floor that justified it. An override outliving its reason holds
// back whatever upstream picks next, so this fails once the parent's
// declared range already starts at the patched floor, or once the parent
// no longer depends on the child or is no longer installed. node_modules
// keeps the parent's original package.json, so its declared range is
// readable even while the override is active.
//
// Empty since @11ty/recursive-copy 4.0.6 (with Eleventy 3.1.8) dropped
// minimatch, the dependency pinned to clear GHSA-g3hv-75wg-m249.
const OVERRIDE_FLOORS = {};
const verTuple = (v) => (v.match(/\d+(?:\.\d+){0,2}/)?.[0] ?? "0").split(".").map(Number);
const verGte = (a, b) => {
  const [x, y] = [verTuple(a), verTuple(b)];
  for (let i = 0; i < 3; i++) if ((x[i] ?? 0) !== (y[i] ?? 0)) return (x[i] ?? 0) > (y[i] ?? 0);
  return true;
};
function checkRedundantOverrides() {
  const pkg = JSON.parse(readFileSync("package.json", "utf8"));
  const overrides = pkg.overrides ?? {};
  for (const [parent, children] of Object.entries(OVERRIDE_FLOORS)) {
    if (!overrides[parent]) continue;
    const parentPkg = join("node_modules", parent, "package.json");
    if (!existsSync(parentPkg)) {
      problems.push(`npm override for ${parent} is redundant: ${parent} is no longer installed. Remove it from package.json "overrides" and OVERRIDE_FLOORS (#1976).`);
      continue;
    }
    const deps = JSON.parse(readFileSync(parentPkg, "utf8")).dependencies ?? {};
    for (const [child, floor] of Object.entries(children)) {
      const range = deps[child];
      if (!range || verGte(range, floor)) {
        problems.push(
          `npm override ${parent} > ${child} is redundant: ${parent} now declares ${child}@${range ?? "(none)"}, at or above the patched ${floor}. ` +
            `Remove it from package.json "overrides" and OVERRIDE_FLOORS, then npm install (#1976).`
        );
      }
    }
  }
}

// ---------------------------------------------------------------------------
// Belvedere posts meet the agreed editorial rules a script can check.
//
// "Belvedere editorial guidelines" (EISS Team shared drive) is the authority.
// The first post shipped without a lede and needed a follow-up PR (#2335).
// This checks the agreed, mechanical rules only: a lede of three or four
// sentences before the first subheading, an FR and a DE sibling for every
// post, and the same date and author in all three. authorNote is optional
// (the templates print it only when set), so it is not checked. Length
// ("about 1,500 words") only warns, since "about" is not a bound. The human
// checks (copy-editing, fact-checking, approvals, the news item) are the
// Belvedere post issue form's checklist.
//
// ponytail: the sentence count splits on . ! ? before a space, so an
// abbreviation such as "e.g." in a lede counts as a break. Write it out.
const BLOG_DIR = join("src", "blog");
const LEDE_RULE_FROM = "2026-12-01"; // agreed that day; earlier posts are exempt
const BLOG_WORDS = [1200, 1800];
// A post and its news item are released together on the post's date (#2349).
// The Starlink post (1 December 2026) and its item (2 December) came before.
const SAME_DAY_FROM = "2027-01-01";
function readPost(file) {
  const src = readFileSync(join(BLOG_DIR, file), "utf8");
  const m = src.match(/^---\n([\s\S]*?)\n---\n([\s\S]*)$/);
  if (!m) return null;
  const fm = {};
  for (const line of m[1].split("\n")) {
    const kv = line.match(/^(\w+):\s*"?(.*?)"?\s*$/);
    if (kv) fm[kv[1]] = kv[2];
  }
  return { fm, body: m[2] };
}
function checkBelvederePosts() {
  if (!existsSync(BLOG_DIR)) return;
  const files = readdirSync(BLOG_DIR).filter((f) => f.endsWith(".md"));
  const news = JSON.parse(readFileSync(join("src", "_data", "news.json"), "utf8"));
  for (const en of files.filter((f) => !/\.(fr|de)\.md$/.test(f))) {
    const slug = en.replace(/\.md$/, "");
    const post = readPost(en);
    if (!post) { problems.push(`Belvedere: ${en} has no front matter.`); continue; }
    const variants = [[en, post]];
    for (const l of ["fr", "de"]) {
      const f = `${slug}.${l}.md`;
      if (!files.includes(f)) { problems.push(`Belvedere: ${en} has no ${l.toUpperCase()} version (${f}).`); continue; }
      variants.push([f, readPost(f)]);
    }
    for (const [f, p] of variants) {
      if (!p) { problems.push(`Belvedere: ${f} has no front matter.`); continue; }
      for (const k of ["date", "author"]) {
        if (p.fm[k] !== post.fm[k]) problems.push(`Belvedere: ${f} ${k} "${p.fm[k] ?? ""}" differs from ${en} ("${post.fm[k] ?? ""}").`);
      }
      if ((post.fm.date ?? "") < LEDE_RULE_FROM) continue;
      const beforeHeading = p.body.split(/^#{2,}\s/m)[0];
      const lede = beforeHeading.match(/<p class="lead">([\s\S]*?)<\/p>/);
      if (!lede) {
        problems.push(`Belvedere: ${f} has no lede. Open with <p class="lead">…</p> before the first subheading.`);
        continue;
      }
      const n = (lede[1].trim().match(/[.!?…][»”"')]*(\s|$)/g) ?? []).length;
      if (n < 3 || n > 4) problems.push(`Belvedere: ${f} lede has ${n} sentence(s). The guidelines ask for three or four.`);
    }
    if ((post.fm.date ?? "") >= SAME_DAY_FROM) {
      for (const it of news.filter((n) => String(n.url || "").endsWith(`/blog/${slug}.html`))) {
        if (it.date !== post.fm.date) problems.push(`Belvedere: the news item "${it.title}" is dated ${it.date}, and ${en} ${post.fm.date}. They are released together, so give both the same date.`);
      }
    }
    if ((post.fm.date ?? "") >= LEDE_RULE_FROM) {
      const words = post.body.replace(/<[^>]+>/g, " ").split(/\s+/).filter(Boolean).length;
      if (words < BLOG_WORDS[0] || words > BLOG_WORDS[1]) {
        console.warn(`note: Belvedere: ${en} is ${words} words. The guidelines ask for about 1,500.`);
      }
    }
  }
}

checkDataKeys();
checkBelvederePosts();
checkRedundantOverrides();
checkBoardLinks();
checkBuiltHtml();
checkUndefinedClasses();
checkCssCollisions();
checkPeopleIndex();
checkThemeSpread();
checkThemeRuleDrift();
checkSitemapCoverage();
checkNoDuplicateInputs();
checkDoubleEscapedMeta();
checkOrphanShareCards();
checkCorpusCitationMeta();

if (problems.length) {
  console.error(`\n✗ build-sanity check failed (${problems.length} problem${problems.length > 1 ? "s" : ""}):\n`);
  for (const p of problems) console.error("  - " + p);
  console.error("");
  process.exit(1);
}
console.log("✓ build-sanity check passed (no duplicate data keys, no scheme-less board links, no empty/junk href/src, no undefined CSS classes, no cross-block CSS class collisions, people hovercard index resolvable, theme spread within bounds, theme patterns identical across their two copies, every paper page in the sitemap, no duplicate build inputs, no double-escaped meta tags, no orphaned or missing share cards, Anthology corpus citation metadata intact, no redundant npm overrides, Belvedere posts with a lede and all three languages).");
