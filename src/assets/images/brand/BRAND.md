# EISS brand assets

Web-ready logo variants for use across the site chrome. Derived from
the canonical brand bundle (`logo-EISS-base/` — kept off-repo because
it ships large AI / TIF / PDF files; the operator holds the source).

Re-run `scripts/derive-logo-variants.py` to regenerate these files
from the source PDF if the brand kit changes (the script needs only
`pip install pymupdf` — no system dependencies).

## Variants

| File | Use | Size |
|---|---|---|
| `logo-mark.svg` | Constellation only — mobile header, favicon source | ~2 KB |
| `logo-lockup.svg` | Constellation + EiSS wordmark, no tagline — desktop site header | ~4 KB |
| `logo-full.svg` | Constellation + EiSS + tagline — `/initiative` page hero, press kit, OG card watermark | ~19 KB |
| `logo-full-1024.png` | High-res raster — Schema.org `logo` URL (Google Knowledge Panel), OG card overlays | ~63 KB |
| `logo-lockup-512.png` | Header raster fallback for any context that can't use SVG | ~17 KB |
| `anthology-mark.svg` | Anthology / Atlas sub-brand constellation — the Atlas signpost on `/anthology` (all locales) and the `/anthology-atlas` masthead | ~1.5 KB |
| `belvedere-mark.svg` | Belvedere (the EISS blog) sub-brand: one viewpoint (the hub, `currentColor`) with lines of sight running out to part of the EISS constellation. Where the Anthology mark is the field seen from its centre, this is one view out from its edge. The narrow cone sits on the diagonal with equal margins, and the spokes are at least 14° apart so they stay separate at 32 px. Below about 24 px it closes up, so a favicon would need its own cut. `/blog.html` masthead and the blog share card | ~1.3 KB |

### The Anthology and Atlas mark

The EISS iconmark is already a constellation, and the Atlas is a network map
of the field. They are one visual idea at two scales, so the sub-brand makes
that explicit rather than inventing a second language: one central hub linked
out to the discipline's research themes, the corpus as an ego network.

**One mark serves both.** The Anthology and the Atlas share `anthology-mark.svg`
rather than carrying separate assets. The design-system handoff ships
`anthology-mark.svg` and `atlas-mark.svg` as byte-identical files for semantic
clarity in that pack, which in a repository is just duplication.

It follows the same recolouring contract as the parent mark (see *Recolouring
via CSS*): the hub circle is `class="logo-text" fill="currentColor"` so it
follows its surface, and the network nodes and lines are
`class="logo-network" fill="var(--brand-network, #73caff)"` so the constellation
blue holds on every surface. That is what lets one asset sit on a light card
and a dark masthead without forking.

**Provenance.** Derived from the corpus co-authorship graph by
`scripts/derive-anthology-mark.mjs`, which emits candidates at several node
counts and seeds for a person to choose from. This frozen mark is the pack's
eight-node cut at pinned seed 2017. The script is a design instrument, not a
build step: it never runs during a site build, and the committed mark does not
change when the corpus does. Its `data/mark-candidates/` output is gitignored.
Tracked in [#1253](https://github.com/EISSeuropa/EISSeuropa.github.io/issues/1253).

### The 10th-anniversary marks (2027)

Two marks for the anniversary year, chosen in
[#1852](https://github.com/EISSeuropa/EISSeuropa.github.io/issues/1852) after
a survey of how peers marked theirs. Both keep the EISS lockup unaltered and
add lettering in Inter, outlined so the files need no font.

| File | Use |
|---|---|
| `eiss-10-lockup.svg` | The anniversary logo: lockup, hairline divider, a "10" as tall as the lockup, "YEARS" over 2017–2027. Email header, signature, social banners. The pattern ESO used for its 50th. On the site until ESSC 2027: header (430 to 880 px and from 1040 px), footer and the /initiative hero, behind `anniversaryLogo` in `src/_data/site.js`. |
| `eiss-10-roundel.svg` | A seal for circular crops in print and slides: "EUROPEAN INITIATIVE FOR SECURITY STUDIES" round the ring, the lockup and "10 YEARS" inside, 2017 · 2027 at the foot. The anniversary seal universities and learned societies use. The ring text drops out below about 64 px, so the roundel is not the social profile picture. |

The social profile picture (export only, white background in use since 15 December 2026) sets the lockup, the divider and the "10" side by side, with 2017–2027 under them. It reads at the 40 to 48 px of a LinkedIn notification and fits the circular crop of X and Bluesky.

Both follow the recolouring contract below. The export set (transparent
logos, profile pictures, banners for X, Mastodon, Bluesky and LinkedIn, email
header and signature) is generated off-repo by
`scripts/derive-anniversary-logo.py <export-dir>`, which also rewrites these
two masters. It needs `pip install fonttools brotli Pillow` and headless
Chrome. Retire both marks from public profiles on 1 January 2028.

## Colours

Sampled from the source PDF:

- **`#73caff`** — network blue (the constellation dots + connecting lines).
  Now also a design token, **`--brand-network`**, declared in `site.css`'s
  `:root`. The SVGs carry `fill="var(--brand-network, #73caff)"`, so the
  identity is inspectable alongside every other colour and assertable in a
  build check, while the fallback keeps the literal for any context that
  cannot resolve a custom property. **It deliberately has no dark-mode
  override**: the constellation holds this value on every surface, which is
  what lets one asset sit on a light header and a dark hero without forking.
  Verified on `/design-system.html`, which renders each mark on a light and a
  dark panel side by side.
- **`#007bc6`** — brand blue (EiSS wordmark + tagline)

The site's `--accent` design token is a text-safe shade of the brand blue:
light mode is `hsl(203 100% 36%)` (= `#0071b8`, hue 203), three points
darker than the logo's `#007bc6` so that it reads as the same blue. The
logo blue is 4.51:1 on white, 0.01 above the WCAG AA floor, and failed on
every tinted card ([#1624](https://github.com/EISSeuropa/EISSeuropa.github.io/issues/1624)).
The accent is **5.18:1 on white and 4.66:1 on the `#f0f3fa` tinted
surface**. Headroom is still modest: check contrast before putting the
accent on any new tint or at reduced opacity. The logo itself, the
favicon, the share cards and the press-kit swatch keep `#007bc6`. Dark mode lifts the lightness to
`hsl(203 100% 66%)` for contrast on the dark canvas, and the print
stylesheet darkens it to `hsl(203 100% 38%)` for ink, both keeping the
brand hue. The whole blue family in `site.css` sits on hue 203; the
non-accent blue-greys (borders, tinted surfaces) share the hue at lower
saturation. This alignment landed via
[#512](https://github.com/EISSeuropa/EISSeuropa.github.io/issues/512);
the earlier indigo `hsl(216 88% 50%)` is gone.

**Semantic / status colours** sit outside this two-blue identity palette
on purpose: amber warnings and the "deferred" / "under watch" pill, a
broadcast-red "live" dot, a "shipped" green, the categorical room-pill
hues on the programme grid, and the EU-flag gold (`#f5b800`) in the 404
illustration. These are functional signal colours, not brand colours,
and are expected to differ from `#007bc6` / `#73caff`.

## Recolouring via CSS

The SVG files use:
- `fill="currentColor"` + `class="logo-text"` on the wordmark/tagline paths
- `fill="#73caff"` + `class="logo-network"` on the constellation paths

So the parent stylesheet can recolour each surface without forking the
asset:

```css
/* default — brand blue on light backgrounds */
.brand-logo { color: var(--brand-blue, #007bc6); }

/* footer — illustrative only. The current footer sits on a light
   surface and keeps the default brand blue. If the footer ever moves to
   a dark background, invert like this: */
.site-footer .brand-logo { color: white; }
.site-footer .brand-logo .logo-network { fill: rgba(255, 255, 255, 0.7); }
```

`currentColor` is universally supported (every SVG renderer; doesn't
require CSS-variable-in-attribute support, which some image
optimisers strip).

## Typography

**Inter** is the sole brand typeface, self-hosted from
`src/assets/fonts/inter/` (variable `woff2`, Latin + Latin-Extended).
It is applied through the `--font-sans` / `--font-display` and `--fs-*`
CSS tokens, with the system sans-serif stack as the fallback. No other
display or body font is used, and no web font is loaded from a third
party. The public press kit (`/press-kit`) names Inter as a brand
element, so the two stay in step.

## Accessibility

Each SVG carries `<title>` + `<desc>` and a `role="img"`, so when used
standalone (no link wrapping it) screen readers announce the brand
name. When used inside an `<a>` that already carries the brand name
in `aria-label`, add `aria-hidden="true"` on the SVG to avoid double
announcement (the convention used by the existing `nav.njk` markup).

## What's NOT in this directory

- The original AI / PDF / TIF source files (large, off-repo)
- Favicon / PWA icons (live at `src/assets/{favicon,apple-touch-icon,
  android-chrome-*,manifest.webmanifest}`) — a purpose-built, hand-
  maintained small-size simplification of the constellation, not
  auto-derived from `logo-mark.svg`
- The grey / black / negative-white print variants (CMYK / single-ink
  versions for partner kits; live in the source bundle, not needed
  for web)
