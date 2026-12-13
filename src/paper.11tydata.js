// hreflang alternates for /papers/<slug>.html when the abstract has a
// translation (#1224). A function, because base.njk reads `alternates` as an
// object and a Nunjucks string in front matter would arrive as text. Papers
// with no translation get no alternates, as before.
module.exports = {
  eleventyComputed: {
    alternates: (data) => {
      const p = data.paper;
      const langs = Object.keys((p && p.abstractTr) || {});
      if (!langs.length) return undefined;
      return Object.fromEntries([
        ["en", `/papers/${p.slug}.html`],
        ...langs.map((l) => [l, `/papers/${p.slug}.${l}.html`]),
      ]);
    },
  },
};
