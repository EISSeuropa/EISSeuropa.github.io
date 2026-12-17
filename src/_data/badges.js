// "Presented at" badges, one SVG per edition (#2525), emitted to
// /assets/badges/<edition>.svg by src/badge-svg.njk and offered on paper and
// author pages as an embed snippet. Authors put them on their own websites
// and CVs, so the SVG is self-contained: system fonts, no external request,
// and solid fills that read on light and dark pages alike.
//
// Widths are estimated from the character count (about 6.1px a character at
// 11px, 6.6px in bold, measured on Verdana and DejaVu Sans), since the SVG has
// to size itself without a browser measuring it.
const corpus = require("./corpus.js");
const { badgeSlug } = require("./authorPages.js");

const CHAR = 6.1;
const CHAR_BOLD = 6.6;
const PAD = 10;
const LEFT_TEXT = "Presented at";

function width(text, bold) {
  return Math.round(text.length * (bold ? CHAR_BOLD : CHAR) + PAD * 2);
}

module.exports = corpus.editions.map((e) => {
  const right = e.display;
  const lw = width(LEFT_TEXT) + 16; // room for the constellation mark
  const rw = width(right, true);
  return {
    slug: badgeSlug(e.key),
    edition: e.display,
    left: LEFT_TEXT,
    right,
    lw,
    rw,
    w: lw + rw,
    h: 24,
  };
});
