/**
 * Directory data for the blog (#1259).
 *
 * Everything a post needs beyond its own words lives here, so publishing is
 * one Markdown file in this directory and no other edit.
 *
 * Before a post is published, check it against "Belvedere editorial
 * guidelines" in the EISS Team shared drive. Among its agreed rules: every
 * post opens with a lede of three or four sentences, before the first
 * subheading, written as <p class="lead">…</p>.
 *
 * scripts/check-build-sanity.mjs (checkBelvederePosts) fails a pull request
 * whose post lacks that lede, an FR or DE version, or a matching date
 * and author across the three. The checks a script cannot make
 * (copy-editing, fact-checking, approvals, the news item) are the
 * "Belvedere post" issue form, which the publishing pull request closes.
 *
 * A post's front matter carries only:
 *
 *   title       the headline
 *   date        YYYY-MM-DD, the publication date. Atom reads this rather
 *               than build time, so a scheduled rebuild does not re-notify
 *               every subscriber. A post dated later has no page, and is in
 *               no list or feed, until the first deploy on that day (#2349).
 *               The post's news item takes the same date.
 *   author      the byline, as the person writes their own name
 *   authorNote  one line of affiliation or standing, e.g. "EISS volunteer,
 *               2027". Deliberately not a profile: volunteers
 *               have no board.json entry and do not need a page.
 *   summary     one or two sentences, shown on /blog.html and in the feed
 *   draft       optional, the ID of the post's Google Doc (the Draft column
 *               of the Belvedere tracker). /blog/index.json publishes it, and
 *               the Belvedere reminders script matches the tracker row on it
 *               to set the row to Published (#2349)
 *
 * Illustrations go in src/assets/images/blog/<slug>/, exported at most
 * 1600px wide (the column is narrower, so that covers high-density
 * screens). Without a caption, plain Markdown:
 *
 *   ![What the image shows](/assets/images/blog/<slug>/figure-1.jpg)
 *
 * With a caption, HTML, which Markdown passes through:
 *
 *   <figure>
 *     <img src="/assets/images/blog/<slug>/figure-1.jpg" alt="What the
 *          image shows" width="1600" height="900" loading="lazy">
 *     <figcaption>Caption. Source or credit.</figcaption>
 *   </figure>
 *
 * Every image needs alt text that says what it shows (RGAA 1.2, 1.3). A
 * purely decorative one takes alt="". width and height are the file's
 * real pixels, so the page does not jump while it loads. FR and DE
 * translations reuse the same file and translate only alt and caption.
 *
 * ponytail: a directory data file, not a plugin and not a CMS. Eleventy
 * renders Markdown out of the box, so the blog is a folder.
 */
const fs = require("fs");
const path = require("path");

module.exports = {
  layout: "post.njk",
  tags: "blog",
  navKey: "blog",
  metaImage: "/assets/images/blog-meta.jpg",
  ogType: "article",
  eleventyComputed: {
    // A post dated after the day of the build has no page until that day
    // (#2349). The daily deploy publishes it, in all three languages.
    permalink: (data) =>
      data.page.date.toISOString().slice(0, 10) > data.releaseDay ? false : `/blog/${data.page.fileSlug}.html`,
    // base.njk reads `description` for <title>'s meta and the share card.
    // A post authors it once, as `summary`.
    description: (data) => data.summary,
    // A translation is a sibling file, `<slug>.fr.md` / `<slug>.de.md` with
    // `lang` set (#1740). Alternates list only the siblings that exist, so
    // the language switcher never points at a missing page.
    alternates: (data) => {
      const base = data.page.fileSlug.replace(/\.(fr|de)$/, "");
      const out = { en: `/blog/${base}.html` };
      for (const l of ["fr", "de"]) {
        if (fs.existsSync(path.join(__dirname, `${base}.${l}.md`))) out[l] = `/blog/${base}.${l}.html`;
      }
      return out;
    },
  },
};
