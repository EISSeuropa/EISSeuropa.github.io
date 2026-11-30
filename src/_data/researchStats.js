// Figures for the conference section of /research (mock), computed from the
// deduplicated Anthology index so they match the counts the Anthology shows.
// `published` counts papers with a recorded published version: a floor, as a
// version is recorded only when someone adds it.
const paperIndex = require("./paperIndex.js");

module.exports = function () {
  const v = typeof paperIndex === "function" ? paperIndex() : paperIndex;
  const papers = v.papers || [];
  const counts = {};
  for (const p of papers) if (p.year) counts[p.year] = (counts[p.year] || 0) + 1;
  const years = Object.keys(counts).map(Number).sort((a, b) => a - b);
  const byYear = [];
  for (let y = years[0]; y <= years[years.length - 1]; y++) {
    // 2020 was deferred into the 2021 edition.
    byYear.push({ year: y, count: counts[y] || 0, deferred: !counts[y] });
  }
  const max = Math.max(...byYear.map((b) => b.count));
  return {
    byYear: byYear.map((b) => ({ ...b, pct: Math.round((b.count / max) * 1000) / 10, isMax: b.count === max })),
    max,
    published: papers.filter((p) => p.publishedUrl).length,
    abstracts: (v.stats && v.stats.abstractCount) || 0,
    prizes: papers.filter((p) => p.prize).length,
  };
};
