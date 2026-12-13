// Translated paper abstracts, by language then slug (#1224).
//
// One JSON file per language, src/_data/paperAbstracts<Lang>.json, each with a
// `translations` map of slug -> abstract. These are EISS translations: the
// English abstract the authors submitted stays authoritative, and every page
// that shows a translation says so. A language with no file is simply absent.
// paperPages.js reads this to give each paper its `langs`, and
// paperPagesI18n.js emits /papers/<slug>.<lang>.html for each one.
const fs = require("fs");
const path = require("path");

const LANGS = ["fr", "de"];

module.exports = Object.fromEntries(
  LANGS.flatMap((lang) => {
    const file = path.join(__dirname, `paperAbstracts${lang[0].toUpperCase()}${lang.slice(1)}.json`);
    if (!fs.existsSync(file)) return [];
    return [[lang, JSON.parse(fs.readFileSync(file, "utf8")).translations || {}]];
  })
);
