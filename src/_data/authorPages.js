// Pagination source for the author pages, /people/<slug>.html (#2522).
//
// One page per Anthology author, from the same deduplicated speaker list the
// by-person view renders (corpus.js), so a page exists for every entry there
// and the slug is the by-person slug (board members keep their board slug).
// The pages show only programme data the Anthology already publishes, plus
// links that are already public elsewhere: the board profile, the NetSec
// Directory profile and an ORCID iD taken from either of them.
//
// An author can ask for their page to be taken down through the correction
// route in #1863. Their slug then goes in authorPagesOptOut.json: no page is
// built, and every link to it falls back to the by-person entry (authorHref).
const corpus = require("./corpus.js");
const paperIndex = require("./paperIndex.js");
const coauthorsIndex = require("./coauthorsIndex.js");
const conferences = require("./conferences.js");
const netsecDirectory = require("./netsecDirectory.json");
const boardSorted = require("./boardSorted.js")();
const { themeSlug } = require("./atlasThemePages.js");
const optOut = new Set((require("./authorPagesOptOut.json").slugs || []).map(String));

const ABSTRACT_CHARS = 280;

// ORCID iDs already published on the board pages and in the NetSec Directory.
// Board members are matched by slug (their author slug is the board slug),
// NetSec members by the profile URL corpus.js joined on.
const orcidByBoardSlug = new Map();
for (const sec of [boardSorted.leadership, boardSorted.boardMembers, boardSorted.support, boardSorted.pastMembers]) {
  for (const p of sec || []) if (p.slug && p.orcid) orcidByBoardSlug.set(p.slug, p.orcid);
}
const orcidByNetsecUrl = new Map(
  (netsecDirectory.members || []).filter((m) => m.url && m.orcid).map((m) => [m.url, m.orcid])
);
function orcidUrl(v) {
  const m = String(v || "").match(/(\d{4}-\d{4}-\d{4}-\d{3}[\dX])/i);
  return m ? `https://orcid.org/${m[1].toUpperCase()}` : null;
}

const paperBySlug = new Map((paperIndex.papers || []).filter((p) => p.slug).map((p) => [p.slug, p]));
const speakerByKey = new Map(corpus.speakers.map((s) => [s.key, s]));
const speakerBySlug = new Map(corpus.speakers.map((s) => [s.slug, s]));

function hasPage(s) {
  return !!s && !optOut.has(s.slug);
}
// Where a link to an author goes: their page, or their by-person entry when
// they opted out.
function authorHref(s) {
  return hasPage(s) ? `/people/${s.slug}.html` : `/anthology.html?person=${encodeURIComponent(s.slug)}`;
}

function snippet(text) {
  const t = String(text || "").replace(/\s+/g, " ").trim();
  if (t.length <= ABSTRACT_CHARS) return t;
  const cut = t.slice(0, ABSTRACT_CHARS);
  return cut.slice(0, cut.lastIndexOf(" ")).replace(/[,.;:]$/, "") + "…";
}

function cityOf(p) {
  if (p.conferenceUrl !== `/${p.year}.html`) return null;
  const c = conferences.byYear[p.year];
  return c ? (c.displayCity && c.displayCity.en) || c.city || null : null;
}

// The open call for papers, if any, for the closing invitation.
function openCall() {
  const today = conferences.today || new Date().toISOString().slice(0, 10);
  for (const c of conferences.upcoming || []) {
    if (c.cfp && c.cfp.closes && c.cfp.closes >= today && (!c.cfp.opens || c.cfp.opens <= today)) {
      return { year: c.year, url: `/${c.slug}.html#call-for-papers`, closes: c.cfp.closes };
    }
  }
  const n = conferences.next;
  return n ? { year: n.year, url: `/${n.slug}.html`, closes: null } : null;
}
const CALL = openCall();

function build() {
  return corpus.speakers.filter(hasPage).map((s) => {
    const orcid = orcidUrl(orcidByBoardSlug.get(s.slug) || (s.netsec && orcidByNetsecUrl.get(s.netsec.url)));
    const themeKeys = paperIndex.speakerThemes[s.slug] || s.themes;
    const themes = themeKeys.map((key) => {
      const en = (corpus.themeLabels[key] || {}).en || key;
      return { key, label: en, dot: paperIndex.themeDot[en] || null, url: `/anthology-atlas/theme/${themeSlug(en)}.html` };
    });
    const papers = s.papers.map((sp) => {
      const p = paperBySlug.get(sp.slug) || {};
      const others = (p.authors || [])
        .map((name) => speakerByKey.get(corpus.canonicalKey(name)))
        .filter((o) => o && o.key !== s.key)
        .map((o) => ({ name: o.name, url: authorHref(o) }));
      return {
        title: sp.title,
        year: sp.year,
        event: `${sp.conferenceLabel} ${sp.year}`,
        conferenceUrl: sp.conferenceUrl,
        programmeUrl: sp.programmeUrl,
        city: cityOf(sp),
        panel: p.panel || null,
        paperUrl: sp.paperUrl,
        slug: sp.slug,
        abstract: snippet(p.abstract),
        prize: sp.prize,
        publishedUrl: sp.publishedUrl,
        coauthors: others,
      };
    });
    const coauthors = (coauthorsIndex[s.key] || []).map((c) => {
      const o = speakerBySlug.get(c.slug);
      return { name: c.name, url: o ? authorHref(o) : `/anthology.html?person=${c.slug}`, shared: c.shared };
    });
    const editionCount = s.editionKeys.length;
    const span = s.firstYear && s.lastYear ? (s.firstYear === s.lastYear ? String(s.firstYear) : `${s.firstYear} to ${s.lastYear}`) : "";
    // Relative entries (the board profile) are made absolute in the template.
    const sameAs = [orcid, s.netsec && s.netsec.url, s.profileUrl].filter(Boolean);
    // The edition of the most recent paper, for the badge.
    const latest = papers[0] || null;
    const description =
      `${s.name}: ${s.count} paper${s.count === 1 ? "" : "s"} at the European Security Studies Conference` +
      (span ? `, ${span}` : "") + "." +
      (themes.length ? ` ${themes.map((t) => t.label).join(", ")}.` : "");
    return {
      slug: s.slug,
      key: s.key,
      description,
      name: s.name,
      affiliation: s.affiliation,
      profileUrl: s.profileUrl,
      category: s.category,
      photo: s.photo,
      netsec: s.netsec,
      orcid,
      themes,
      papers,
      coauthors,
      count: s.count,
      editionCount,
      span,
      sameAs,
      latestEvent: latest ? latest.event : null,
      latestBadge: latest ? badgeSlug(latest.conferenceUrl) : null,
      call: CALL,
    };
  });
}

// Badge file per edition (#2525): /assets/badges/<edition>.svg, named after
// the edition page ("2026", "joint-2024", "Ukraine").
function badgeSlug(conferenceUrl) {
  return String(conferenceUrl || "").replace(/^\//, "").replace(/\.html$/, "") || null;
}

const pages = build();
module.exports = pages;
module.exports.authorHref = authorHref;
module.exports.badgeSlug = badgeSlug;
module.exports.hasPage = hasPage;
module.exports.optOut = optOut; // for scripts/test-corpus.mjs
