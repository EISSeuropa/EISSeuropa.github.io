// Pagination source for the translated paper pages (#1224):
// /papers/<slug>.<lang>.html for every paper whose abstract has a translation
// in paperTranslations.js. Same entries as paperPages.js, with `lang` set and
// `abstract` swapped for the translation. The English abstract travels as
// `abstractEn` for the page's description fallback. Titles, names,
// affiliations and panels stay in their original language.
const paperPages = require("./paperPages.js");

module.exports = function () {
  return paperPages().flatMap((p) =>
    Object.entries(p.abstractTr || {}).map(([lang, abstract]) => ({
      ...p,
      lang,
      abstractEn: p.abstract,
      abstract,
    }))
  );
};
