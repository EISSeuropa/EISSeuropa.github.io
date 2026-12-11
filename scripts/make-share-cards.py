#!/usr/bin/env python3
"""
Generate 1200×630 Open Graph / Twitter share cards for the EISS site
from a parameterised SVG template.

Why this exists
---------------
Several /assets/images/*-meta.jpg files in the repo were nominally
"per-page" but were identical copies of the index logo image. This
script produces genuinely page-specific cards so a LinkedIn / Twitter
preview of /board.html looks different from /membership.html.

Pipeline
--------
1. For each entry in CARDS below (and each Atlas theme), fill TEMPLATE
   with the page's eyebrow / title / subtitle.
2. scripts/card_raster.py renders the SVG with headless Chrome (or macOS
   qlmanage), keeps the 1200×630 band and writes the JPEG to
   src/assets/images/ (#2153). Chrome is on GitHub's runners and in cloud
   sessions, so any machine can regenerate a card.
3. src/_data/shareCardAlt.json records the text of every card, for
   og:image:alt and for --refresh.

Re-run after editing CARDS or TEMPLATE. Needs Chrome or Chromium (or
CHROME_BIN), node, and Pillow from scripts/requirements.txt.

Usage
-----
    python3 scripts/make-share-cards.py              # every template and Atlas card
    python3 scripts/make-share-cards.py board news   # only those slugs
    python3 scripts/make-share-cards.py --alt-only   # only src/_data/shareCardAlt.json
    python3 scripts/make-share-cards.py --refresh    # cards whose text changed (daily, #2157)
    python3 scripts/make-share-cards.py --papers     # one card per paper page (deploy, #2156)
"""
from __future__ import annotations

import base64
import hashlib
import importlib.util
import json
import re
import shutil
import subprocess
import sys
import tempfile
from html import escape
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import card_raster  # noqa: E402
ROOT = Path(__file__).resolve().parent.parent
OUT_DIR = ROOT / "src" / "assets" / "images"
BRAND_DIR = ROOT / "src" / "assets" / "images" / "brand"


def brand_svg_inner(name: str) -> tuple[str, str]:
    """Read a brand SVG (logo-lockup.svg / logo-mark.svg) and return its
    (viewBox, inner_markup) with the <svg> wrapper and the <title>/<desc>
    accessibility nodes stripped, so the paths can be dropped into a
    nested <svg> on the card. Reading the canonical brand files at
    generation time keeps the card logo in lockstep with the brand kit:
    re-run derive-logo-variants.py + this script and the cards inherit
    any logo change, rather than carrying a hand-copied approximation."""
    raw = (BRAND_DIR / name).read_text(encoding="utf-8")
    view_box = re.search(r'viewBox="([^"]+)"', raw).group(1)
    inner = re.sub(r"<svg\b[^>]*>", "", raw, count=1).replace("</svg>", "")
    inner = re.sub(r"<title\b[^>]*>.*?</title>", "", inner, flags=re.S)
    inner = re.sub(r"<desc\b[^>]*>.*?</desc>", "", inner, flags=re.S)
    return view_box, inner.strip()

# Each card produces:
#   src/assets/images/<slug>-meta.jpg          — English (always)
#   src/assets/images/<slug>-meta.fr.jpg       — French  (if "fr" in i18n)
#   src/assets/images/<slug>-meta.de.jpg       — German  (if "de" in i18n)
#
# `i18n` holds per-language (eyebrow, title, subtitle). For untranslated
# slugs (archive years, programmes without translated pages), only "en"
# is provided.
#
# Adding a new language:
#   1. Add the key under `i18n` for each card you want translated.
#   2. The base layout (src/_layouts/base.njk) auto-swaps the metaImage
#      suffix from -meta.jpg to -meta.<lang>.jpg on pages whose
#      `lang` front-matter matches — so the file just needs to exist.
CARDS = [
    # A `photo` (under src/assets/images/, with its alt in PHOTO_ALT) makes a
    # photo card. Photos go to pages about the conferences and the people of
    # the network. Every other card is a night card with a brand mark (#2435).
    # The default card (site.defaultMetaImage) shows no eyebrow (#2432).
    {"slug": "index", "photo": "2025/eiss2025-P1064942.jpg", "i18n": {
        "en": {"eyebrow": "EISS", "title": "European Initiative for Security Studies",
               "subtitle": "Europe's largest gathering on security issues"},
        "fr": {"eyebrow": "EISS", "title": "Initiative européenne pour les études de sécurité",
               "subtitle": "Le plus grand rassemblement européen sur les questions de sécurité"},
        "de": {"eyebrow": "EISS", "title": "Europäische Initiative für Sicherheitsstudien",
               "subtitle": "Europas größte Versammlung zu Sicherheitsfragen"},
    }},
    # Conference cards split two ways (see #536):
    #   - The upcoming / live edition gets its OWN card, titled with the
    #     full conference name ("European Security Studies Conference"),
    #     below as the `2027` slug; /2027 (+ .fr/.de) point their metaImage
    #     at 2027-meta.*.
    #   - The archived years (/2025, /2024) and the /past index share the
    #     `past` card, titled "EISS Annual Conference".
    # Rollover: when this edition becomes past, repoint /2027 to past-meta
    # and add the next edition here under its own slug. See
    # docs/new-conference.md.
    {"slug": "2027", "photo": "2025/eiss2025-P1075099.jpg", "i18n": {
        "en": {"eyebrow": "ESSC 2027", "title": "European Security Studies Conference",
               "subtitle": "10–11 June 2027 · University of Belgrade"},
        "fr": {"eyebrow": "ESSC 2027", "title": "Conférence européenne d'études de sécurité",
               "subtitle": "10–11 juin 2027 · Université de Belgrade"},
        "de": {"eyebrow": "ESSC 2027", "title": "Europäische Konferenz für Sicherheitsstudien",
               "subtitle": "10.–11. Juni 2027 · Universität Belgrad"},
    }},
    {"slug": "board", "i18n": {
        "en": {"eyebrow": "About", "title": "The People",
               "subtitle": "The EISS board and support team"},
        "fr": {"eyebrow": "À propos", "title": "L'équipe",
               "subtitle": "Le bureau et l'équipe de soutien d'EISS"},
        "de": {"eyebrow": "Über uns", "title": "Die Personen",
               "subtitle": "Der EISS-Vorstand und das Unterstützungsteam"},
    }},
    {"slug": "past", "photo": "dsc-231-900x596.jpg", "i18n": {
        "en": {"eyebrow": "Conferences", "title": "EISS Annual Conference",
               "subtitle": "Every edition since 2017"},
        "fr": {"eyebrow": "Conférences", "title": "Conférence annuelle de l'EISS",
               "subtitle": "Toutes les éditions depuis 2017"},
        "de": {"eyebrow": "Konferenzen", "title": "EISS-Jahreskonferenz",
               "subtitle": "Alle Ausgaben seit 2017"},
    }},
    {"slug": "programmes", "i18n": {
        "en": {"eyebrow": "Research programmes", "title": "Programmes",
               "subtitle": "Coercive Statecraft · NetSec · Euro-SWAMOS · Global Risks"},
        "fr": {"eyebrow": "Programmes de recherche", "title": "Programmes",
               "subtitle": "Coercition étatique · NetSec · Euro-SWAMOS · Global Risks"},
        "de": {"eyebrow": "Forschungsprogramme", "title": "Programme",
               "subtitle": "Coercive Statecraft · NetSec · Euro-SWAMOS · Global Risks"},
    }},
    {"slug": "initiative", "photo": "51437313219-507d11832e-h.jpg", "i18n": {
        "en": {"eyebrow": "About", "title": "The Initiative",
               "subtitle": "Network and platform for European security studies"},
        "fr": {"eyebrow": "À propos", "title": "L'Initiative",
               "subtitle": "Réseau et plateforme pour les études européennes de sécurité"},
        "de": {"eyebrow": "Über uns", "title": "Die Initiative",
               "subtitle": "Netzwerk und Plattform für europäische Sicherheitsstudien"},
    }},
    {"slug": "membership", "photo": "dsc-263-900x596.jpg", "i18n": {
        "en": {"eyebrow": "Join us", "title": "Membership",
               "subtitle": "Open · Multidisciplinary · Geographically inclusive"},
        "fr": {"eyebrow": "Rejoignez-nous", "title": "Adhésion",
               "subtitle": "Ouverte · Multidisciplinaire · Géographiquement inclusive"},
        "de": {"eyebrow": "Werden Sie Mitglied", "title": "Mitgliedschaft",
               "subtitle": "Offen · Multidisziplinär · Geografisch inklusiv"},
    }},
    {"slug": "events", "photo": "dsc-111-900x596.jpg", "i18n": {
        "en": {"eyebrow": "For members", "title": "Members' Events",
               "subtitle": "Roundtables · Early-career seminars · Doctoral workshops"},
        "fr": {"eyebrow": "Pour les membres", "title": "Événements des membres",
               "subtitle": "Tables rondes · Séminaires jeunes chercheurs · Ateliers doctoraux"},
        "de": {"eyebrow": "Für Mitglieder", "title": "Veranstaltungen für Mitglieder",
               "subtitle": "Runde Tische · Nachwuchsseminare · Doktoranden-Workshops"},
    }},
    {"slug": "accessibility", "i18n": {
        "en": {"eyebrow": "Legal", "title": "Accessibility statement",
               "subtitle": "WCAG 2.1 AA · EN 301 549"},
        "fr": {"eyebrow": "Mentions légales", "title": "Déclaration d'accessibilité",
               "subtitle": "WCAG 2.1 AA · EN 301 549"},
        "de": {"eyebrow": "Rechtliches", "title": "Erklärung zur Barrierefreiheit",
               "subtitle": "WCAG 2.1 AA · EN 301 549"},
    }},
    {"slug": "policy", "i18n": {
        "en": {"eyebrow": "Legal", "title": "Privacy Policy",
               "subtitle": "GDPR-compliant data handling at eiss-europa.com"},
        "fr": {"eyebrow": "Mentions légales", "title": "Politique de confidentialité",
               "subtitle": "Traitement des données conforme au RGPD sur eiss-europa.com"},
        "de": {"eyebrow": "Rechtliches", "title": "Datenschutzerklärung",
               "subtitle": "DSGVO-konforme Datenverarbeitung auf eiss-europa.com"},
    }},
    {"slug": "terms", "i18n": {
        "en": {"eyebrow": "Legal", "title": "Terms & Conditions",
               "subtitle": "Registration, membership, refunds, mailings"},
        "fr": {"eyebrow": "Mentions légales", "title": "Conditions générales",
               "subtitle": "Inscription, adhésion, remboursements, envois"},
        "de": {"eyebrow": "Rechtliches", "title": "Allgemeine Geschäftsbedingungen",
               "subtitle": "Anmeldung, Mitgliedschaft, Rückerstattungen, Mailings"},
    }},
    {"slug": "NetSecSchool", "i18n": {
        "en": {"eyebrow": "Programme", "title": "NetSec Summer School",
               "subtitle": "Early-career scholars summer school"},
    }},
    {"slug": "euroswamos", "photo": "euroswamos-cohort-outdoor.jpg", "i18n": {
        "en": {"eyebrow": "Programme", "title": "Euro-SWAMOS",
               "subtitle": "Summer Workshop on Military Operations"},
    }},
    {"slug": "coercion", "i18n": {
        "en": {"eyebrow": "Programme", "title": "Coercive Statecraft",
               "subtitle": "Conditions for effective coercion · with the EUI"},
    }},
    {"slug": "GlobalRisks", "i18n": {
        "en": {"eyebrow": "Survey", "title": "Global Risks to the EU",
               "subtitle": "Annual survey of European security expert opinion"},
    }},
    {"slug": "news", "i18n": {
        "en": {"eyebrow": "Latest", "title": "News",
               "subtitle": "Conferences · publications · prizes · partnerships"},
        "fr": {"eyebrow": "Actualités", "title": "Actualités",
               "subtitle": "Conférences · publications · prix · partenariats"},
        "de": {"eyebrow": "Aktuelles", "title": "Aktuelles",
               "subtitle": "Konferenzen · Publikationen · Preise · Partnerschaften"},
    }},
    # English only, like the blog itself (#1259). Posts inherit it through
    # src/blog/blog.11tydata.js.
    {"slug": "blog", "i18n": {
        "en": {"eyebrow": "The EISS Blog", "title": "Belvedere",
               "subtitle": "Writing from the EISS network on European security studies"},
        "fr": {"eyebrow": "Le blog de l'EISS", "title": "Belvédère",
               "subtitle": "Des textes du réseau EISS sur les études de sécurité européennes"},
        "de": {"eyebrow": "Der EISS-Blog", "title": "Belvedere",
               "subtitle": "Beiträge aus dem EISS-Netzwerk zu europäischen Sicherheitsstudien"},
    }, "motif": "belvedere-mark.svg"},
    {"slug": "roadmap", "i18n": {
        "en": {"eyebrow": "Development", "title": "Roadmap",
               "subtitle": "Shipped · in progress · planned"},
        "fr": {"eyebrow": "Développement", "title": "Feuille de route",
               "subtitle": "Publié · en cours · prévu"},
        "de": {"eyebrow": "Entwicklung", "title": "Roadmap",
               "subtitle": "Veröffentlicht · in Arbeit · geplant"},
    }},
    # NOTE: the `anthology` card lives in scripts/make-anthology-social.py — a
    # bespoke, marketing-oriented card (+ square/story social images). Do not
    # add an `anthology` entry here, or the two would fight over the same file.
]


def atlas_theme_cards() -> list[dict]:
    """One card per Atlas research theme (#1255), in all three languages.

    It was EN-only while the theme pages were. #1495 published them in French
    and German, and base.njk rewrites `-meta.jpg` to `-meta.<lang>.jpg` for a
    non-English page without checking the file exists, so the 34 new pages
    advertised cards that were never generated: a shared French Atlas link
    previewed as a blank card. The labels and the joining word come from the
    same catalogs the pages use, so the card cannot say something the page
    does not.

    The themes come from src/_data/atlasThemePages.js via node, rather than
    being retyped here: that module is what the pages paginate over, so a theme
    added to the corpus produces a page and a card from one source. Retyping
    seventeen names into this file would be a drift bug waiting to happen."""
    try:
        out = subprocess.run(
            ["node", "-e",
             "const m=require('./src/_data/atlasThemePages.js');"
             "process.stdout.write(JSON.stringify(m()))"],
            cwd=ROOT, capture_output=True, text=True, timeout=60, check=True,
        ).stdout
        themes = json.loads(out)
    except Exception as exc:  # node missing, module broken, malformed JSON
        print(f"  ! skipping Atlas theme cards: {exc}", file=sys.stderr)
        return []
    # Read from the i18n catalog rather than retyped here, for the same reason
    # the theme list is read from its module: two copies of a string drift.
    try:
        cat = json.loads(subprocess.run(
            ["node", "-e",
             "const i=require('./src/_data/i18n.js');const d=typeof i==='function'?i():i;"
             "process.stdout.write(JSON.stringify({en:d.en.atlas,fr:d.fr.atlas,de:d.de.atlas}))"],
            cwd=ROOT, capture_output=True, text=True, timeout=60, check=True,
        ).stdout)
    except Exception as exc:
        print(f"  ! Atlas theme cards fall back to English: {exc}", file=sys.stderr)
        cat = {}

    def entry(t: dict, lang: str) -> dict:
        a = cat.get(lang) or {}
        label = (t.get("label") or {}).get(lang) or t["name"]
        first, last = t.get("firstYear"), t.get("lastYear")
        joiner = a.get("yearRangeJoiner", "to")
        span = str(first) if first == last else f"{first} {joiner} {last}"
        return {
            "eyebrow": a.get("title", "Anthology Atlas"),
            "title": label,
            "subtitle": f"{t['count']} {a.get('papers', 'papers')} · {span}",
        }

    return [
        {
            "slug": f"atlas-theme-{t['slug']}",
            "motif": "anthology-mark.svg",
            "i18n": {lang: entry(t, lang) for lang in ("en", "fr", "de")},
        }
        for t in themes
    ]

# The share card (#2432, #2435).
#
# Every card is authored on a 1200x1200 square with its content in the
# centred 630 px band (y 285 to 915), and card_raster keeps that band as a
# 1200x630 JPEG (the Open Graph / summary_large_image ratio). The square is a
# leftover of the qlmanage pipeline, kept so every renderer crops the same way.
#
# Two grounds, one layout:
#   - A photo card (a `photo` key in CARDS): a conference photo under an
#     overlay on the brand hue (203) that darkens the left side for the text.
#     For pages about the conferences and the people of the network.
#   - A night card (everything else): a dark hue-203 field with a brand mark
#     on the right. The EISS constellation by default, the Anthology mark for
#     the Atlas and paper cards, the Belvedere mark for the blog.
# Both carry the white anniversary lockup top left, then the eyebrow, title,
# subtitle and eiss-europa.com, laid out from the foot of the band upwards.
# From 1 January 2028 the lockup returns to logo-lockup.svg (design system,
# "EISS at Ten", and docs/anniversary-2027.md).
CROP_TOP = 285  # (1200 - 630) / 2
LOCKUP = "eiss-10-lockup.svg"
TEXT_X = 80
TEXT_W = 700           # px of runway for the text at x=80, clear of the mark
WIDE_TEXT_W = 1040     # paper cards: the whole band, the mark recedes
FOOTER_Y = 843         # baseline of eiss-europa.com, 72 px above the band's foot
# Average Inter advance as a fraction of the font size, measured on the
# three locales' titles (bold) and subtitles (regular).
CHAR_W = 0.48

CARD_TEMPLATE = """<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" viewBox="0 0 1200 1200" width="1200" height="1200">
  <defs>
    <style>{font_face}</style>
    <radialGradient id="night" cx="0.82" cy="0.30" r="0.9" gradientUnits="objectBoundingBox">
      <stop offset="0%" stop-color="hsl(203, 80%, 20%)"/>
      <stop offset="55%" stop-color="hsl(203, 70%, 11%)"/>
      <stop offset="100%" stop-color="hsl(210, 60%, 8%)"/>
    </radialGradient>
    <linearGradient id="shade" x1="0" y1="0" x2="1" y2="0">
      <stop offset="0%" stop-color="hsl(203, 75%, 10%)" stop-opacity="0.96"/>
      <stop offset="45%" stop-color="hsl(203, 75%, 10%)" stop-opacity="0.88"/>
      <stop offset="80%" stop-color="hsl(203, 75%, 12%)" stop-opacity="0.35"/>
      <stop offset="100%" stop-color="hsl(203, 75%, 12%)" stop-opacity="0.15"/>
    </linearGradient>
  </defs>
  <rect width="1200" height="1200" fill="hsl(203, 70%, 11%)"/>
  {ground}
  {lockup}
  <g font-family="'Inter', -apple-system, system-ui, sans-serif">
    {eyebrow_block}
    {title_block}
    {subtitle_block}
    <text x="80" y="{footer_y}" font-size="21" font-weight="600" fill="#73caff">eiss-europa.com</text>
  </g>
</svg>
"""


def inter_face() -> str:
    """Embed Inter (the brand typeface) as a base64 @font-face so the card
    text renders in Inter rather than qlmanage's system fallback. The Latin
    subset covers the French/German accents in the titles. font-display
    block forces the renderer to wait for the (already-local) font."""
    woff2 = (ROOT / "src" / "assets" / "fonts" / "inter" / "latin-wght-normal.woff2").read_bytes()
    b64 = base64.b64encode(woff2).decode("ascii")
    return (
        "@font-face{font-family:'Inter';font-style:normal;font-weight:100 900;"
        f"font-display:block;src:url(data:font/woff2;base64,{b64}) format('woff2');}}"
    )


def photo_data_uri(rel: str) -> str:
    """A card's photo, inlined so the SVG renders with no file access."""
    raw = (OUT_DIR / rel).read_bytes()
    return "data:image/jpeg;base64," + base64.b64encode(raw).decode("ascii")


def build_lockup() -> str:
    """The anniversary lockup in white (its currentColor parts), top left at
    80 / 72 px inside the band, 380 px wide."""
    view_box, inner = brand_svg_inner(LOCKUP)
    _, _, w, h = (float(v) for v in view_box.split())
    height = round(380 * h / w)
    return (
        f'<svg x="80" y="{CROP_TOP + 72}" width="380" height="{height}" viewBox="{view_box}" '
        f'preserveAspectRatio="xMinYMin meet" style="color:#ffffff">{inner}</svg>'
    )


# Sub-brand marks: square, with a currentColor part pinned to the brand blue.
SQUARE_MARKS = {"anthology-mark.svg", "belvedere-mark.svg"}


def build_motif(name: str = "logo-mark.svg") -> str:
    """The constellation mark, large and bleeding off the top-right of the
    visible band, used at low opacity as a background texture.

    The Atlas theme cards (#1255) pass anthology-mark.svg instead: that mark IS
    a network map of the corpus, so on a card about one research theme it says
    what the page is without words. It is square where logo-mark is wide, so it
    gets its own box rather than being letterboxed into the wide one."""
    view_box, inner = brand_svg_inner(name)
    box = (
        # The Belvedere viewpoint only reads with its hub, so the whole mark
        # sits inside the band rather than bleeding off the top.
        'x="820" y="370" width="320" height="320"'
        if name == "belvedere-mark.svg"
        else 'x="800" y="120" width="400" height="400"'
        if name in SQUARE_MARKS
        # Low enough that the band shows most of the constellation. At
        # y=150 the crop kept only a few stray lines and half a node (#2153).
        else 'x="690" y="236" width="640" height="287"'
    )
    # anthology-mark.svg paints its hub with fill="currentColor" so one asset
    # can recolour per surface. Inside this card there is nothing to inherit
    # from, so the hub rendered grey against a blue network. Pin it to the
    # brand blue, which is what the mark shows everywhere else on the site.
    colour = ' color="#007bc6"' if name in SQUARE_MARKS else ""
    return (
        f'<svg {box} viewBox="{view_box}"{colour} '
        f'preserveAspectRatio="xMidYMid meet">{inner}</svg>'
    )


def build_night_mark(name: str = "logo-mark.svg", opacity: float = 0.9) -> str:
    """A brand mark on the right of the night ground. Its currentColor hub
    is white here, its network keeps #73caff."""
    view_box, inner = brand_svg_inner(name)
    box = ('x="790" y="330" width="350" height="350"' if name == "belvedere-mark.svg"
           # Clear of a two-line title at 62 px, which can run to x=780.
           else 'x="770" y="365" width="400" height="400"' if name in SQUARE_MARKS
           else 'x="580" y="345" width="680" height="305"')
    return (f'<svg {box} viewBox="{view_box}" preserveAspectRatio="xMidYMid meet" '
            f'style="color:#ffffff" opacity="{opacity}">{inner}</svg>')


def ground_markup(photo: str | None = None, mark: str | None = None) -> str:
    """The photo and its overlay, or the night field and its mark."""
    if photo:
        return (f'<image x="0" y="{CROP_TOP}" width="1200" height="630" preserveAspectRatio="xMidYMid slice" '
                f'href="{photo}" xlink:href="{photo}"/>'
                f'<rect x="0" y="{CROP_TOP}" width="1200" height="630" fill="url(#shade)"/>')
    return (f'<rect x="0" y="{CROP_TOP}" width="1200" height="630" fill="url(#night)"/>'
            + (mark or build_night_mark()))


def wrap(text: str, size: int, width: int = TEXT_W) -> list[str]:
    """Greedy word wrap for a runway of `width` px."""
    per_line = int(width / (CHAR_W * size))
    lines, line = [], ""
    for word in text.split():
        if line and len(line) + 1 + len(word) > per_line:
            lines.append(line)
            line = word
        else:
            line = f"{line} {word}".strip()
    return lines + [line]


def text_lines(lines: list[str], x: int, y: int, lead: int, attrs: str) -> str:
    tspans = "".join(f'<tspan x="{x}" dy="{0 if i == 0 else lead}">{escape(line)}</tspan>'
                     for i, line in enumerate(lines))
    return f'<text x="{x}" y="{y}" {attrs}>{tspans}</text>'


def layout_title(title: str, width: int, max_lines: int) -> tuple[int, list[str]]:
    """The largest size at which the title fits in `max_lines`. A short title
    gets the display size, a paper title the smaller steps, and a title that
    fits nowhere is cut with an ellipsis on its last line."""
    sizes = (80, 62, 56, 50) if max_lines <= 3 else (54, 48, 44, 40, 36)
    for size in sizes:
        lines = wrap(title, size, width)
        if size == 80 and len(lines) > 1:
            continue
        if len(lines) <= max_lines:
            return size, lines
    per_line = int(width / (CHAR_W * size))
    kept = lines[:max_lines]
    kept[-1] = kept[-1][: per_line - 1].rstrip(" ,:;") + "\u2026"
    return size, kept


def card_svg(strings: dict, lockup: str, font_face: str, photo: str | None = None,
             mark: str | None = None, show_eyebrow: bool = True, wide: bool = False) -> str:
    """One card: `strings` has `eyebrow`, `title` and an optional `subtitle`.
    `photo` is a data URI for a photo card, `mark` the night card's mark
    markup (default: the EISS constellation). `wide` is the paper layout:
    the text takes the whole band and the title up to four lines."""
    width = WIDE_TEXT_W if wide else TEXT_W
    y = FOOTER_Y - 50
    subtitle_block = ""
    if strings.get("subtitle"):
        sub_size, sub_lead = 23, 32
        sub_lines = wrap(strings["subtitle"], sub_size, width)[:2]
        first_sub = y - (len(sub_lines) - 1) * sub_lead
        subtitle_block = text_lines(sub_lines, TEXT_X, first_sub, sub_lead,
                                    f'font-size="{sub_size}" font-weight="400" fill="hsl(203, 40%, 86%)"')
        y = first_sub - sub_size - 26
    size, lines = layout_title(strings["title"], width, 4 if wide else 3)
    lead = round(size * 1.05)
    first = y - (len(lines) - 1) * lead
    title_block = text_lines(lines, TEXT_X, first, lead,
                             f'font-size="{size}" font-weight="700" '
                             f'letter-spacing="{round(-size * 0.025, 1)}" fill="#ffffff"')
    eyebrow_block = ""
    if show_eyebrow and strings.get("eyebrow"):
        # Cap height of Inter is about 0.73 em: 30 px between the eyebrow and
        # the title's cap line. Uppercase before escaping, as escape() writes
        # an apostrophe as &#x27; and .upper() would break that entity.
        eyebrow_y = round(first - 0.73 * size - 30)
        eyebrow_block = (f'<text x="{TEXT_X}" y="{eyebrow_y}" font-size="20" font-weight="700" '
                         f'letter-spacing="2.8" fill="#73caff">{escape(strings["eyebrow"].upper())}</text>')
    return CARD_TEMPLATE.format(
        font_face=font_face, ground=ground_markup(photo, mark), lockup=lockup,
        eyebrow_block=eyebrow_block, title_block=title_block,
        subtitle_block=subtitle_block, footer_y=FOOTER_Y)


def rasterize(svg_path: Path, dest_name: str) -> Path:
    """Render the 1200×1200 SVG and keep the centred 1200×630 band as
    `src/assets/images/<dest_name>`, e.g. `index-meta.jpg`. Chrome or
    qlmanage, whichever card_raster finds (#2153)."""
    return card_raster.rasterize(svg_path, 1200, 630, OUT_DIR / dest_name)


def dest_filename(slug: str, lang: str) -> str:
    """English uses the bare `<slug>-meta.jpg` form (so existing
    front-matter references continue to work). Other languages get a
    suffix that base.njk auto-swaps to when `lang != "en"`."""
    return f"{slug}-meta.jpg" if lang == "en" else f"{slug}-meta.{lang}.jpg"


def atlas_catalog() -> dict:
    return json.loads(subprocess.run(
        ["node", "-e",
         "const i=require('./src/_data/i18n.js');const d=typeof i==='function'?i():i;"
         "process.stdout.write(JSON.stringify({en:d.en.atlas,fr:d.fr.atlas,de:d.de.atlas}))"],
        cwd=ROOT, capture_output=True, text=True, check=True).stdout)


def atlas_map_strings(corpus: dict | None = None, cat: dict | None = None) -> dict:
    """{lang: (title, subtitle)} for the Atlas map card. Shared by the card
    and its alt text, so the two cannot disagree (#2158)."""
    from atlas_map_card import load_corpus

    corpus = corpus or load_corpus()
    cat = cat or atlas_catalog()
    papers = len(corpus.get("papers", []))
    authors = len(corpus.get("authors", []))
    theme_count = len(corpus.get("themes", []))
    return {
        lang: (a["title"], f"{papers} {a['papers']} · {authors} {a['authors']} · "
                           f"{theme_count} {a['statThemes']}")
        for lang, a in cat.items()
    }


def anthology_module():
    """make-anthology-social.py, which owns the anthology-meta cards."""
    spec = importlib.util.spec_from_file_location(
        "make_anthology_social", ROOT / "scripts" / "make-anthology-social.py")
    mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)
    return mod


def make_atlas_map_cards() -> None:
    """The Atlas card is the map itself, redrawn per locale (#1545).

    Every other card here is the house template: lockup, title, subtitle. The
    Atlas one is a picture of the corpus, because that is what sells the map,
    and it used to be a hand capture of the running page (#1156). A capture
    cannot be translated, and the hub labels are the reader's language since
    #1495, so all three are generated from the corpus by
    scripts/atlas_map_card.py using the layout the browser uses."""
    from atlas_map_card import load_corpus, write_card

    corpus = load_corpus()
    cat = json.loads(subprocess.run(
        ["node", "-e",
         "const i=require('./src/_data/i18n.js');const d=typeof i==='function'?i():i;"
         "process.stdout.write(JSON.stringify({en:d.en.atlas,fr:d.fr.atlas,de:d.de.atlas}))"],
        cwd=ROOT, capture_output=True, text=True, check=True).stdout)
    themes = json.loads(subprocess.run(
        ["node", "-e", "const m=require('./src/_data/atlasThemePages.js');"
         "process.stdout.write(JSON.stringify(m()))"],
        cwd=ROOT, capture_output=True, text=True, check=True).stdout)

    strings = atlas_map_strings(corpus, cat)
    work = Path(tempfile.mkdtemp(prefix="atlas-map-"))
    for lang in ("en", "fr", "de"):
        a = cat[lang]
        labels = {t["name"]: (t.get("label") or {}).get(lang, t["name"]) for t in themes}
        labels["__untagged__"] = a["untagged"]
        title, subtitle = strings[lang]
        svg_path = write_card(lang, title, subtitle, labels,
                              work / f"atlas-map-{lang}.svg")
        out = rasterize(svg_path, dest_filename("anthology-atlas", lang))
        print(f"  \u2713 {out.relative_to(ROOT)}  ({out.stat().st_size // 1024} KB)")


ALT_INDEX = ROOT / "src" / "_data" / "shareCardAlt.json"
LOGO = {"en": "EISS logo", "fr": "Logo de l'EISS", "de": "EISS-Logo"}
COLON = {"en": ":", "fr": " :", "de": ":"}


LOGO10 = {"en": "EISS at Ten logo", "fr": "Logo des dix ans de l'EISS", "de": "Logo zehn Jahre EISS"}
OVER = {"en": "over a photo of", "fr": "sur une photo", "de": "über einem Foto"}
# What each card photo shows, per locale, after OVER. Keyed by the `photo`
# path in CARDS. The wording follows the alt text of the photo on its page.
PHOTO_ALT = {
    "2025/eiss2025-P1064942.jpg": {
        "en": "a session at the 2025 EISS Annual Conference in Thessaloniki",
        "fr": "d'une session de la conférence annuelle 2025 de l'EISS à Thessalonique",
        "de": "einer Sitzung der EISS-Jahreskonferenz 2025 in Thessaloniki",
    },
    "2025/eiss2025-P1075099.jpg": {
        "en": "a plenary session at the 2025 EISS Annual Conference in Thessaloniki",
        "fr": "d'une séance plénière de la conférence annuelle 2025 de l'EISS à Thessalonique",
        "de": "einer Plenarsitzung der EISS-Jahreskonferenz 2025 in Thessaloniki",
    },
    "dsc-231-900x596.jpg": {
        "en": "a full lecture hall at the 2019 EISS Annual Conference in Paris",
        "fr": "d'un amphithéâtre comble à la conférence annuelle 2019 de l'EISS à Paris",
        "de": "eines vollen Hörsaals bei der EISS-Jahreskonferenz 2019 in Paris",
    },
    "51437313219-507d11832e-h.jpg": {
        "en": "participants under parasols on the terrace of the 2021 EISS Annual Conference in Lisbon",
        "fr": "de participants sous des parasols sur la terrasse de la conférence annuelle 2021 de l'EISS à Lisbonne",
        "de": "von Teilnehmenden unter Sonnenschirmen auf der Terrasse der EISS-Jahreskonferenz 2021 in Lissabon",
    },
    "dsc-263-900x596.jpg": {
        "en": "participants in discussion at the 2019 EISS Annual Conference in Paris",
        "fr": "de participants en discussion à la conférence annuelle 2019 de l'EISS à Paris",
        "de": "von Teilnehmenden im Gespräch bei der EISS-Jahreskonferenz 2019 in Paris",
    },
    "dsc-111-900x596.jpg": {
        "en": "a panel at the 2019 EISS Annual Conference in Paris",
        "fr": "d'un panel de la conférence annuelle 2019 de l'EISS à Paris",
        "de": "eines Panels der EISS-Jahreskonferenz 2019 in Paris",
    },
    "euroswamos-cohort-outdoor.jpg": {
        "en": "Euro-SWAMOS participants gathered outdoors in Berlin",
        "fr": "des participants d'Euro-SWAMOS réunis en plein air à Berlin",
        "de": "der Teilnehmenden von Euro-SWAMOS im Freien in Berlin",
    },
}


def card_alt(lang: str, t: dict, photo: str | None = None, eyebrow: bool = True) -> str:
    """The alt text of a card: the logo (and the photo, on a photo card),
    then what the card says, in order."""
    subtitle = t.get("subtitle", "").replace(" · ", ", ")
    lead = f"{LOGO10[lang]} {OVER[lang]} {PHOTO_ALT[photo][lang]}" if photo else LOGO10[lang]
    words = f"{t['eyebrow']}{COLON[lang]} {t['title']}" if eyebrow else t["title"]
    return f"{lead}. {words}." + (f" {subtitle}." if subtitle else "")


def alt_index() -> dict:
    """The text each card shows, keyed by its file name, so base.njk can give
    og:image:alt the words on the card rather than the page title. The shared
    cards (home, past, board) carry other words than most pages that use them,
    and Bluesky, Mastodon and LinkedIn read this alt to screen-reader users.

    It is also the fingerprint `--refresh` compares: a data-derived card whose
    entry changes is a card whose figures changed (#2157)."""
    index = {}
    for card in CARDS + atlas_theme_cards():
        for lang, t in card["i18n"].items():
            index[dest_filename(card["slug"], lang)] = card_alt(
                lang, t, card.get("photo"), eyebrow=card["slug"] != "index")
    # The two cards drawn by other code (#2158).
    for lang, t in anthology_module().og_strings().items():
        index[dest_filename("anthology", lang)] = (
            f"{LOGO[lang]}. {t['kicker']}{COLON[lang]} The European Security Studies Anthology. "
            f"{t['lead']} {t['stats'].replace(' · ', ', ')}.")
    for lang, (title, subtitle) in atlas_map_strings().items():
        index[dest_filename("anthology-atlas", lang)] = (
            f"{title}{COLON[lang]} {subtitle.replace(' · ', ', ')}.")
    return index


def write_alt_index(index: dict | None = None) -> dict:
    index = index if index is not None else alt_index()
    ALT_INDEX.write_text(json.dumps(index, ensure_ascii=False, indent=2,
                                    sort_keys=True) + "\n", encoding="utf-8")
    print(f"  ✓ {ALT_INDEX.relative_to(ROOT)}  ({len(index)} cards)")
    return index


def render_cards(only: set[str] | None = None, langs: dict | None = None) -> None:
    """Regenerate the CARDS and Atlas theme cards. `only` limits to slugs,
    `langs` ({slug: {lang, ...}}) to some languages of a slug."""
    lockup, font_face = build_lockup(), inter_face()
    marks: dict[str, str] = {}
    jobs = []
    # Atlas theme cards are appended rather than written into CARDS, since they
    # are derived from the corpus rather than authored here (#1255).
    for card in CARDS + atlas_theme_cards():
        if only is not None and card["slug"] not in only:
            continue
        photo = photo_data_uri(card["photo"]) if card.get("photo") else None
        name = card.get("motif", "logo-mark.svg")
        mark = None if photo else marks.setdefault(name, build_night_mark(name))
        for lang, strings in card["i18n"].items():
            if langs and card["slug"] in langs and lang not in langs[card["slug"]]:
                continue
            svg = card_svg(strings, lockup, font_face, photo, mark,
                           show_eyebrow=card["slug"] != "index")
            jobs.append((svg, 1200, 630, OUT_DIR / dest_filename(card["slug"], lang)))
    card_raster.rasterize_many(jobs)
    for *_, dest in jobs:
        print(f"  ✓ {dest.relative_to(ROOT)}  ({dest.stat().st_size // 1024} KB)")


def refresh() -> None:
    """Regenerate only the cards whose text changed, and the alt index.

    Run daily by roadmap-refresh.yml (#2157). The Atlas theme, Atlas map and
    Anthology cards print figures from the corpus, so they go stale whenever
    the corpus grows. Comparing the alt index before and after finds exactly
    those cards, and a card whose text is unchanged is never re-encoded, so
    the daily pull request stays empty on a quiet day."""
    old = json.loads(ALT_INDEX.read_text(encoding="utf-8")) if ALT_INDEX.exists() else {}
    new = alt_index()
    changed = sorted(f for f in new if new[f] != old.get(f)
                     or not (OUT_DIR / f).exists())
    if not changed and old == new:
        print("  share cards current")
        return
    by_slug: dict[str, set[str]] = {}
    for f in changed:
        m = re.match(r"(.+)-meta(?:\.([a-z]{2}))?\.jpg$", f)
        by_slug.setdefault(m.group(1), set()).add(m.group(2) or "en")
    if "anthology" in by_slug:
        anthology_module().main()  # the OG cards and the social images share the figures
    if "anthology-atlas" in by_slug:
        make_atlas_map_cards()
    rest = {k: v for k, v in by_slug.items() if k not in ("anthology", "anthology-atlas")}
    if rest:
        render_cards(set(rest), rest)
    write_alt_index(new)


# ---------------------------------------------------------------------------
# One card per paper page (#2156).
#
# 315 cards are not committed: at about 60 KB each they would add 20 MB to the
# repository every time the template changes. The deploy job makes them before
# Eleventy runs, into the gitignored src/assets/images/papers/, and keeps them
# in the Actions cache. src/_data/paperCards.js lists the cards present, and
# paper.njk falls back to the Anthology card for a paper without one, so a
# deploy preview or a local build without Chrome still builds.
PAPER_DIR = OUT_DIR / "papers"
PAPER_MANIFEST = PAPER_DIR / "manifest.json"


def paper_card_strings(p: dict) -> dict:
    conf = re.sub(r"^European Security Studies Conference (\d{4})$", r"ESSC \1",
                  p["conferenceName"])
    authors = p["authorNames"]
    byline = ", ".join(authors)
    if len(byline) > 80 and len(authors) > 3:
        byline = ", ".join(authors[:3]) + " et al."
    return {"eyebrow": f"Anthology · {conf}", "title": p["title"], "subtitle": byline}


def make_paper_cards() -> None:
    papers = json.loads(subprocess.run(
        ["node", "-e",
         "const m=require('./src/_data/paperPages.js');"
         "process.stdout.write(JSON.stringify((typeof m==='function'?m():m).map("
         "p=>({slug:p.slug,title:p.title,conferenceName:p.conferenceName,authorNames:p.authorNames}))))"],
        cwd=ROOT, capture_output=True, text=True, check=True, timeout=120).stdout)
    # A card is redrawn when its text or the drawing code changes.
    code = hashlib.sha256(b"".join(
        (ROOT / "scripts" / f).read_bytes() for f in ("make-share-cards.py", "card_raster.py"))
    ).hexdigest()[:12]
    PAPER_DIR.mkdir(parents=True, exist_ok=True)
    old = json.loads(PAPER_MANIFEST.read_text(encoding="utf-8")) if PAPER_MANIFEST.exists() else {}
    lockup, font_face = build_lockup(), inter_face()
    # The title takes the whole band, so the mark recedes behind it.
    mark = build_night_mark("anthology-mark.svg", 0.3)
    manifest, jobs = {}, []
    for p in papers:
        strings = paper_card_strings(p)
        key = hashlib.sha256((code + json.dumps(strings, sort_keys=True)).encode()).hexdigest()[:16]
        # Title first: a screen reader should reach the paper before the edition.
        alt = (f"{LOGO10['en']}. {strings['title']}. {strings['subtitle']}. "
               f"{strings['eyebrow'].replace(' · ', ', ')}.")
        manifest[p["slug"]] = {"key": key, "alt": alt}
        dest = PAPER_DIR / f"{p['slug']}.jpg"
        if old.get(p["slug"], {}).get("key") != key or not dest.exists():
            jobs.append((card_svg(strings, lockup, font_face, mark=mark, wide=True), 1200, 630, dest))
    for stale in PAPER_DIR.glob("*.jpg"):
        if stale.stem not in manifest:
            stale.unlink()
    card_raster.rasterize_many(jobs)
    PAPER_MANIFEST.write_text(json.dumps(manifest, ensure_ascii=False, indent=1, sort_keys=True),
                              encoding="utf-8")
    print(f"  ✓ {PAPER_DIR.relative_to(ROOT)}  ({len(jobs)} drawn, "
          f"{len(manifest) - len(jobs)} cached, {len(manifest)} papers)")


def main() -> None:
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    args = sys.argv[1:]
    if args == ["--alt-only"]:
        write_alt_index()
        return
    if args == ["--refresh"]:
        refresh()
        return
    if args == ["--papers"]:
        make_paper_cards()
        return
    # Optional slug filter: `make-share-cards.py news board` regenerates only
    # those cards. No args → regenerate all house-template and Atlas cards.
    only = set(args) or None
    if only is None or "anthology-atlas" in only:
        make_atlas_map_cards()
    render_cards(only)
    write_alt_index()


if __name__ == "__main__":
    main()
