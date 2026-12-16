/* The vocabulary site search expands queries with (#2482), published as
 * /data/search-synonyms.json by src/search-synonyms.njk for this site's
 * search.js and for netsec-cost.eu's.
 *
 * Two parts, from two sources:
 *   - groups: the hand-kept synonym groups in searchSynonyms.json.
 *   - themes: the 17 Anthology themes (THEME_RULES in corpus.js), with
 *     their EN/FR/DE labels and their Atlas theme page per locale, so a
 *     query that names a theme, or matches a group tied to one, can link
 *     to the papers on it. A theme label also counts as a term of its
 *     theme's group, so "Dissuasion" typed on the English site finds the
 *     deterrence papers.
 *
 * The `re` matching rules of the themes stay out, as in themeVocab.js.
 */
const synonyms = require("./searchSynonyms.json");
const corpus = require("./corpus.js");
const atlasThemePages = require("./atlasThemePages.js");
const site = require("./site.js");

const LOCALES = ["en", "fr", "de"];

module.exports = function () {
  const pages = typeof atlasThemePages === "function" ? atlasThemePages() : atlasThemePages;
  const slugByKey = Object.fromEntries(pages.map((p) => [p.key, p.slug]));
  const themes = {};
  for (const [key, label] of Object.entries(corpus.themeLabels)) {
    const slug = slugByKey[key];
    themes[key] = {
      label,
      url: slug
        ? Object.fromEntries(LOCALES.map((l) => [l, `${site.url}/anthology-atlas/theme/${slug}${l === "en" ? "" : "." + l}.html`]))
        : null,
    };
  }
  return {
    _documentation:
      "Synonym groups and theme links for site search on eiss-europa.com and netsec-cost.eu. Built from src/_data/searchSynonyms.json and the Anthology theme vocabulary. Matching ignores case and accents, except for terms of two capital letters, which match only in capitals.",
    version: synonyms.version,
    groups: synonyms.groups,
    themes,
  };
};
