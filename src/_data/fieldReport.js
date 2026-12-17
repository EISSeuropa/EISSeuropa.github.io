// The figures behind /anthology-report.html (#2524), "The field in numbers":
// a yearly account of the annual conference built from the corpus on every
// build, so it is current without editing. Renewal and co-authorship come
// from corpusRenewal.js (the same rows as the table on /anthology.html), and
// the theme shares and published follow-ups are counted here.
//
// Scope: the annual editions (EISS to 2025, ESSC from 2026), as in
// corpusRenewal.js. The joint events and the Ukraine workshop are a
// different kind of event and are left out.
//
// Chart geometry is computed here, so the SVG templates only draw.
const corpus = require("./corpus.js");
const paperIndex = require("./paperIndex.js");
const renewalFn = require("./corpusRenewal.js");
const { themeSlug } = require("./atlasThemePages.js");

const ANNUAL = new Set(["EISS", "ESSC"]);
const renewal = renewalFn();

const annualPapers = (paperIndex.papers || []).filter((p) => p.year && ANNUAL.has(p.conferenceLabel));
const years = renewal.rows.map((r) => r.year);

const pct = (n, d) => (d ? Math.round((100 * n) / d) : 0);

const rows = renewal.rows.map((r) => {
  const ps = annualPapers.filter((p) => p.year === r.year);
  const published = ps.filter((p) => p.publishedUrl || p.doi).length;
  return {
    year: r.year,
    label: `${r.label} ${r.year}`,
    url: r.url,
    papers: r.papers,
    authors: r.authors,
    newcomerPct: r.newcomerPct,
    coauthoredPct: 100 - r.soloPct,
    authorsPerPaper: r.authorsPerPaper,
    published,
    publishedPct: pct(published, ps.length),
  };
});

// Theme shares: for each theme, the share of each edition's papers tagged
// with it. Rows ordered by their share across all annual papers.
const themeNames = [...new Set(annualPapers.flatMap((p) => p.theme || []))];
const themeKeyByEn = new Map(Object.entries(corpus.themeLabels).map(([k, v]) => [v.en, k]));
const themes = themeNames
  .map((name) => {
    const total = annualPapers.filter((p) => (p.theme || []).includes(name)).length;
    const cells = years.map((y) => {
      const ps = annualPapers.filter((p) => p.year === y);
      const n = ps.filter((p) => (p.theme || []).includes(name)).length;
      const share = pct(n, ps.length);
      // Shading: the accent mixed into the cell, up to 45% for a share of 40%
      // or more. Past 45% the body text loses contrast in one mode or the
      // other, and every cell prints its figure.
      return { year: y, n, pct: share, heat: Math.min(45, Math.round((share / 40) * 45)) };
    });
    // Labels in the three languages, for the FR and DE pages (#2528).
    const key = themeKeyByEn.get(name) || null;
    const labels = (key && corpus.themeLabels[key]) || { en: name, fr: name, de: name };
    return { name, key, labels, url: `/anthology-atlas/theme/${themeSlug(name)}.html`, total, totalPct: pct(total, annualPapers.length), cells, dot: paperIndex.themeDot[name] || null };
  })
  .sort((a, b) => b.total - a.total);
const untagged = annualPapers.filter((p) => !(p.theme || []).length).length;

// The theme whose share grew most between the first three and the last
// three editions, for the lede.
function avg(cells) {
  return cells.reduce((s, c) => s + c.pct, 0) / (cells.length || 1);
}
const k = Math.min(3, Math.floor(years.length / 2));
const moves = themes.map((t) => ({ name: t.name, labels: t.labels, from: Math.round(avg(t.cells.slice(0, k))), to: Math.round(avg(t.cells.slice(-k))) }));
const rising = [...moves].sort((a, b) => b.to - b.from - (a.to - a.from))[0];

// Column chart geometry, one series, on a fixed plot box. `max` is the top
// of the axis, rounded up to a clean step.
const W = 560;
const H = 240;
const PAD = { top: 24, right: 8, bottom: 30, left: 40 };
function columns(key, opts) {
  const vals = rows.map((r) => r[key]);
  const step = opts.step;
  const max = opts.max || Math.ceil(Math.max(...vals) / step) * step;
  const plotW = W - PAD.left - PAD.right;
  const plotH = H - PAD.top - PAD.bottom;
  const band = plotW / rows.length;
  const bw = Math.min(24, band * 0.6);
  const hi = vals.indexOf(Math.max(...vals));
  const bars = rows.map((r, i) => {
    const v = r[key];
    const h = (v / max) * plotH;
    const x = PAD.left + band * i + (band - bw) / 2;
    const y = PAD.top + plotH - h;
    const rad = Math.min(4, h);
    // A column with a 4px rounded top, square at the baseline.
    const d = h > 0
      ? `M${x.toFixed(1)},${(PAD.top + plotH).toFixed(1)}V${(y + rad).toFixed(1)}Q${x.toFixed(1)},${y.toFixed(1)} ${(x + rad).toFixed(1)},${y.toFixed(1)}H${(x + bw - rad).toFixed(1)}Q${(x + bw).toFixed(1)},${y.toFixed(1)} ${(x + bw).toFixed(1)},${(y + rad).toFixed(1)}V${(PAD.top + plotH).toFixed(1)}Z`
      : "";
    return {
      d,
      cx: +(x + bw / 2).toFixed(1),
      top: +y.toFixed(1),
      value: v,
      label: r.label,
      year: r.year,
      // Direct labels on the latest edition and the highest value only.
      labelled: i === rows.length - 1 || i === hi,
    };
  });
  const ticks = [];
  for (let t = 0; t <= max; t += step) ticks.push({ value: t, y: +(PAD.top + plotH - (t / max) * plotH).toFixed(1) });
  return { W, H, PAD, base: PAD.top + plotH, left: PAD.left, right: W - PAD.right, bars, ticks, unit: opts.unit || "" };
}

const last = rows[rows.length - 1];
const first = rows[0];
const totalPublished = annualPapers.filter((p) => p.publishedUrl || p.doi).length;

module.exports = {
  rows,
  first,
  last,
  editions: rows.length,
  papers: annualPapers.length,
  authors: new Set(annualPapers.flatMap((p) => (p.authors || []).map(corpus.canonicalKey))).size,
  totalPublished,
  totalPublishedPct: pct(totalPublished, annualPapers.length),
  themes,
  untagged,
  rising,
  charts: {
    papers: columns("papers", { step: 25 }),
    newcomers: columns("newcomerPct", { step: 25, max: 100, unit: "%" }),
    coauthored: columns("coauthoredPct", { step: 25, max: 100, unit: "%" }),
    published: columns("publishedPct", { step: 10, unit: "%" }),
  },
};
