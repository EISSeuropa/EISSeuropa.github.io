/* The Anthology Atlas — proof of concept renderer (#1124, #1129).
   Vanilla, no dependencies. Reads /data/anthology-atlas.json (projected from
   src/_data/paperIndex.js by src/_data/anthologyAtlas.js): one deduplicated
   paper universe drawn as a bipartite map — nodes ↔ the 17 research-theme
   hubs (+ an UNTAGGED hub). Two lenses over the SAME universe:

     Papers  — one dot per paper, coloured by the research theme it is drawn
               to; multi-theme papers settle between hubs, so the bridges show.
     Authors — one dot per deduplicated author (#1129), anchored to the
               theme hubs their papers touch, with co-author edges drawn on
               top so collaboration clusters settle out. Dot size = papers.

   Sibling of the NetSec Atlas (atlas-poc.js), which maps *people* across the
   whole Action; this one maps the Anthology corpus (CLAUDE.md: don't rebuild
   NetSec's systems). Hand-rolled force layout, deterministic seed, DPR-aware
   canvas, dark/light read from EISS CSS variables (re-read on theme flip),
   reduced motion renders the settled layout without animating.

   Markers (Papers lens):
     · has an Anthology landing page → solid theme-coloured dot (315/511);
       papers without a page render as a faint ring, so curation gaps show.
     · Best Paper Prize winner            → gold ring.
     · published version on record (DOI)  → subtle inner ring. */
(function () {
  'use strict';
  const canvas = document.getElementById('atlas-canvas');
  const card = document.getElementById('atlas-card');
  const statsEl = document.getElementById('atlas-stats');
  const yearsEl = document.getElementById('atlas-years');
  const themesEl = document.getElementById('atlas-themes');
  const lensEl = document.getElementById('atlas-lens');
  const authorOptsEl = document.getElementById('atlas-authoropts');
  const paperOptsEl = document.getElementById('atlas-paperopts');
  const findEl = document.getElementById('atlas-find');
  const findListEl = document.getElementById('atlas-find-list');
  // Copy-link row (#1445) and the text twin of the current view (#1446).
  const shareRowEl = document.getElementById('atlas-shareopts');
  // Set on the seventeen theme pages (#1255), empty on the whole map.
  const pageThemeName = (document.querySelector('.atlas-shell[data-atlas-theme]') || { getAttribute: () => '' })
    .getAttribute('data-atlas-theme') || '';
  const shareBtnEl = document.getElementById('atlas-share');
  const listEl = document.getElementById('atlas-list');
  // The link after the canvas lands on the list, so open it on the way (RGAA 1.1.8).
  document.querySelector('[data-atlas-list-jump]')?.addEventListener('click', () => { if (listEl) listEl.open = true; });
  const listSummaryEl = document.getElementById('atlas-list-summary');
  const listItemsEl = document.getElementById('atlas-list-items');
  const listHeadEl = document.getElementById('atlas-list-head');
  const listMoreEl = document.getElementById('atlas-list-more');
  const LIST_CAP = 200;   // enough to browse, short of dumping 500 links
  const findMsgEl = document.getElementById('atlas-find-msg');
  const filtersEl = document.getElementById('atlas-filters');
  const filtersSummaryEl = document.getElementById('atlas-filters-label') || document.getElementById('atlas-filters-summary');
  const filtersClearEl = document.getElementById('atlas-filters-clear');
  const filtersHintEl = document.getElementById('atlas-filters-hint');
  const yearsBulkEl = document.getElementById('atlas-years-bulk');
  const themesBulkEl = document.getElementById('atlas-themes-bulk');
  const liveEl = document.getElementById('atlas-live');
  const findingsEl = document.getElementById('atlas-findings');
  // The corpus over time (#1192).
  const timeRowEl = document.getElementById('atlas-time');
  const timeRangeEl = document.getElementById('atlas-time-range');
  const timePlayEl = document.getElementById('atlas-time-play');
  const timeLabelEl = document.getElementById('atlas-time-label');
  const STEP_MS = 1500;
  // Theme hub panel (#1465).
  const hubPanelEl = document.getElementById('atlas-hub');
  const hubNameEl = document.getElementById('atlas-hub-name');
  const hubMetaEl = document.getElementById('atlas-hub-meta');
  const hubBridgesEl = document.getElementById('atlas-hub-bridges');
  const hubFilterEl = document.getElementById('atlas-hub-filter');
  const hubActionsEl = document.getElementById('atlas-hub-actions');
  const hubCloseEl = document.getElementById('atlas-hub-close');
  // The build's own per-theme facts, handed over in a JSON script tag rather
  // than recomputed here. Keyed by the theme name, which is the join key the
  // ?themes= param and the map already share.
  const themeFacts = (function () {
    const el = document.getElementById('atlas-theme-index');
    const out = {};
    if (!el) return out;
    try {
      JSON.parse(el.textContent).forEach((t) => { out[t.name] = t; });
    } catch (e) { /* the panel degrades to the counts the map computes */ }
    return out;
  })();
  const legendPapers = document.getElementById('atlas-legend');
  const legendAuthors = document.getElementById('atlas-legend-authors');
  // Welcome strip + guided-tour controls (#1134).
  const welcomeEl = document.getElementById('atlas-welcome');
  const welcomeDismiss = document.getElementById('atlas-welcome-dismiss');
  const welcomeTour = document.getElementById('atlas-welcome-tour');
  const tourTrigger = document.getElementById('atlas-help');
  // Zoom cluster (#1433) + the reset that also undoes a hub drag (#1434).
  const zoomInBtn = document.getElementById('atlas-zoom-in');
  const zoomOutBtn = document.getElementById('atlas-zoom-out');
  const zoomResetBtn = document.getElementById('atlas-zoom-reset');
  if (!canvas || !canvas.getContext) return;
  const ctx = canvas.getContext('2d');

  // Every string this file injects comes from the page's own catalog (#1495),
  // so the map speaks whichever language the page is in. The English defaults
  // stay inline as the fallback: if the blob is missing or malformed the map
  // still reads, in English, rather than rendering "undefined" at the reader.
  const STRINGS = (function () {
    const el = document.getElementById('atlas-strings');
    if (!el) return {};
    try { return JSON.parse(el.textContent) || {}; } catch (e) { return {}; }
  })();
  const t = (key, fallback) => (STRINGS[key] == null ? fallback : STRINGS[key]);
  // The theme pages exist per locale (#1495), and the page tells us which one
  // it is through the html lang attribute rather than a second data blob.
  const pageLang = document.documentElement.lang || 'en';
  const themeSuffix = pageLang === 'en' ? '' : '.' + pageLang;
  // The hub names in the graph data are the English vocabulary, which is the
  // join key. What a reader sees is the label for this page's locale (#1492),
  // read from the theme index the page already embeds for the hub panel.
  const THEME_LABELS = (function () {
    const el = document.getElementById('atlas-theme-index');
    const out = {};
    if (!el) return out;
    try {
      JSON.parse(el.textContent).forEach((th) => {
        if (th && th.name && th.label) out[th.name] = th.label[pageLang] || th.label.en || th.name;
      });
    } catch (e) { /* the English names remain, which is readable */ }
    return out;
  })();
  const hubLabel = (h) => (h.type === 'untagged'
    ? t('untagged', 'Untagged')
    : (THEME_LABELS[h.name] || h.name));
  // Fills {name}-style placeholders. Split/join rather than a regex, so a
  // value carrying a dollar sign or a brace cannot rewrite the template.
  const fill = (str, vars) => Object.keys(vars).reduce(
    (acc, k) => acc.split('{' + k + '}').join(vars[k]), String(str)
  );

  const reduceMotion = window.matchMedia
    && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  function mulberry32(a) {
    return function () {
      a |= 0; a = (a + 0x6D2B79F5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  const cssVar = (n) => getComputedStyle(document.documentElement).getPropertyValue(n).trim();

  // A stable colour per theme hub, drawn from a small brand-adjacent wheel so
  // the ring of hubs is legible rather than monochrome. The wheel lives in
  // site.css as --atlas-wheel-N (#1660), because the theme chips on the
  // Anthology lists and the paper pages carry the same hue as a dot and a
  // second copy here would drift. Read once per theme change and cached on
  // `theme`: hubColour runs per node per frame, so it must not reach for
  // getComputedStyle itself.
  function readWheel() {
    const out = [];
    for (let i = 0; ; i++) {
      const c = cssVar('--atlas-wheel-' + i);
      if (!c) break;
      out.push(c);
    }
    // A stylesheet that failed to load leaves the map monochrome rather than
    // colourless, which is legible and says something is wrong.
    return out.length ? out : ['#0973de'];
  }

  // Effective theme: honour the site's manual toggle (data-theme), else the
  // OS preference — mirrors theme.js's currentEffective().
  function isDark() {
    const attr = document.documentElement.getAttribute('data-theme');
    if (attr === 'dark') return true;
    if (attr === 'light') return false;
    return !!(window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches);
  }

  let theme = {};
  function readTheme() {
    theme = {
      dark: isDark(),
      muted: cssVar('--text-muted') || '#5a6679',
      subtle: cssVar('--text-subtle') || '#7a8598',
      accent: cssVar('--accent') || '#0a84ff',
      ink: cssVar('--text') || '#0b1220',
      // The stage surface, for the halo that keeps text readable over dots.
      stage: cssVar('--bg-elev') || '#ffffff',
      warning: cssVar('--atlas-prize') || cssVar('--warning') || '#f59e0b',
      // Graph chrome, read from the same tokens the legend swatches use, so
      // the map and its key cannot drift apart.
      edge: cssVar('--atlas-edge') || '#2f9fe0',
      inactive: cssVar('--atlas-inactive') || '#9aa7bd',
      wheel: readWheel(),
    };
  }

  // A paper takes the colour of the theme hub it is drawn to, so hue means one
  // thing on this page. Papers used to be coloured by edition year off a second
  // full-spectrum wheel, which put twelve edition hues and seventeen theme hues
  // in the same visual field with no way to tell which scale a colour belonged
  // to. Edition now lives in the chips, the hover card and the URL, where it is
  // read as a label rather than guessed from a hue. Multi-theme papers take
  // their first hub and settle between hubs by position, which is what makes
  // the thematic bridges legible.
  function paperColour(n) {
    const h = n.hubs && n.hubs.length ? hubById[n.hubs[0]] : null;
    return h ? hubFill(h) : theme.muted;
  }

  // ── State ──
  let hubs = [], hubById = {};
  let papers = [], authors = [];
  let coEdges = [];                // {a, b, weight} — author node refs (#1129)
  let paperEdges = [];             // {a, b, weight} — paper node refs (#1188)
  let yearsAsc = [];
  let editions = [];               // {key, label, short, year, count}, newest first (#1153)
  let upcoming = null;             // {key, label, count, ...} while a programme is ahead (#2527)
  let lens = 'papers';             // 'papers' | 'authors'
  let collabOnly = false;          // Authors lens: hide solo-only authors
  let abstractsOnly = false;       // Papers lens: dim papers without an abstract (#1152)
  let paperEdgesOn = false;        // Papers lens: draw paper-to-paper adjacency (#1188)
  const activeEditions = new Set(); // edition keys currently shown (#1153)
  const activeHubs = new Set();    // theme hubs currently shown
  let hovered = null, draggingHub = null;
  // View transform (#1433). One world-space layout, scaled and translated at
  // paint time, so the force simulation never learns about zoom. Screen =
  // world * view.k + view.{x,y}.
  const view = { k: 1, x: 0, y: 0 };
  const MIN_K = 1, MAX_K = 8;
  let panning = null;               // {sx, sy, ox, oy} while a pan drag is live
  let gestureMoved = false;         // a pan/drag happened, so pointerup is not a click
  let hubsMoved = false;            // a theme hub has been dragged out of its seeded spot
  // Touch (#1431): there is no hover, so the first tap on a node pins its card
  // and the second follows the link.
  let pinned = null;
  let pinnedHub = null;            // theme hub whose panel is open (#1465)
  let bridge = null;               // {a, b} hubs whose shared papers are the view (#1468)
  let pendingBridge = null;        // a bridge restored from the URL, waiting for boot
  let pendingHub = null;           // a theme panel restored from the URL (#1473)
  let timeEditions = [];           // annual editions, oldest first (#1192)
  let playTimer = null;
  let loadFailed = false;          // the fetch failed, so the stage says so
  const coarse = !!(window.matchMedia && window.matchMedia('(pointer: coarse)').matches);
  let spotlight = null;            // node pinned by the Find control (#1154)
  let spotlightSet = null;         // {ids:Set, label:string} pinned by an author click (#1190)
  let W = 0, H = 0, dpr = 1;
  let small = false;  // a phone-width stage: smaller hubs and labels
  let seededW = -1, resizeTimer = 0;  // width the layout was last seeded at

  const items = () => (lens === 'authors' ? authors : papers);

  function hubColour(h) { return theme.wheel[h.wheel % theme.wheel.length]; }
  function hubFill(h) { return h.type === 'untagged' ? theme.inactive : hubColour(h); }
  // The count on a hub is 12px bold, so it needs 4.5:1 (#2503). White fails on
  // the lighter half of the wheel, so each hub takes white or near-black,
  // whichever contrasts more. `col` is ctx.fillStyle as the canvas normalised
  // it: "#rrggbb", or "rgba(...)" for a colour with alpha.
  const inkCache = new Map();
  function inkOn(col) {
    if (inkCache.has(col)) return inkCache.get(col);
    let rgb;
    if (col.charAt(0) === '#') rgb = [1, 3, 5].map((i) => parseInt(col.substr(i, 2), 16));
    else rgb = (col.match(/[\d.]+/g) || [0, 0, 0]).slice(0, 3).map(Number);
    const lin = rgb.map((v) => { v /= 255; return v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); });
    const L = 0.2126 * lin[0] + 0.7152 * lin[1] + 0.0722 * lin[2];
    const ink = 1.05 / (L + 0.05) >= (L + 0.05) / (0.0058 + 0.05) ? '#fff' : '#0b0f1a';
    inkCache.set(col, ink);
    return ink;
  }

  function nodeVisible(n) {
    // Edition (#1153): a paper falls in one edition; an author in several
    // (#1129) — shown when ANY of their editions is selected. Joint events
    // are their own chips rather than lumped into their calendar year.
    const edOk = n.type === 'author'
      ? n.editions.some((k) => activeEditions.has(k))
      : activeEditions.has(n.edition);
    if (!edOk) return false;
    if (lens === 'authors' && collabOnly && !n.coCount) return false;
    // A bridge is the intersection of two themes (#1468): the papers that
    // carry both, or the authors who have worked in both. Sits alongside the
    // chips rather than inside them, since the chip rows are a union.
    if (bridge && !(n.hubs.indexOf(bridge.a.id) !== -1 && n.hubs.indexOf(bridge.b.id) !== -1)) return false;
    return n.hubs.some((id) => activeHubs.has(id));
  }

  function resize() {
    const r = canvas.getBoundingClientRect();
    dpr = window.devicePixelRatio || 1;
    W = r.width; H = r.height;
    canvas.width = Math.round(W * dpr);
    canvas.height = Math.round(H * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  // Per-lens hub membership + counts (a hub's dot label shows how many of the
  // current lens's nodes touch it). Recomputed on every lens switch.
  function recountHubs() {
    hubs.forEach((h) => { h.count = 0; h.members = []; });
    items().forEach((n) => n.hubs.forEach((id) => {
      const h = hubById[id];
      if (h) { h.count++; h.members.push(n.id); }
    }));
  }

  // ── Layout ──
  function seedPositions() {
    const rand = mulberry32(lens === 'authors' ? 40517 : 19172);
    const cx = W / 2, cy = H / 2;
    // A theme page puts its own hub in the middle of the stage and the others
    // on the ring, so the papers the page is about open in the centre of the
    // first screen instead of wherever the ring placed them (#2506).
    const centre = pageThemeName ? hubs.find((h) => h.name === pageThemeName) : null;
    const ring = centre ? hubs.filter((h) => h !== centre) : hubs.slice();
    // Untagged is not a research theme, and at the top of the ring it sat
    // between the two largest ones. It goes to the bottom (#2512).
    const untagged = ring.findIndex((h) => h.type === 'untagged');
    if (untagged !== -1) ring.splice(Math.floor(ring.length / 2), 0, ring.splice(untagged, 1)[0]);
    small = W < 640;
    // Room for the labels outside the ring, and for the nodes round each hub.
    // A phone stage is portrait, so its ring is a tall ellipse.
    const rx = W * (small ? 0.34 : 0.33), ry = H * (small ? 0.41 : 0.34);
    // On a phone the desktop radii made the hubs overlap one another.
    hubs.forEach((h) => { h.r = small ? Math.max(10, Math.sqrt(h.count) * 1.9) : Math.max(16, Math.sqrt(h.count) * 3.6); });
    // Each hub gets a share of the ring in proportion to its size, so two
    // large neighbours no longer touch where an even spacing put them.
    const pad = small ? 10 : 16;
    const total = ring.reduce((t, h) => t + h.r + pad, 0);
    let acc = 0;
    ring.forEach((h) => {
      const share = (h.r + pad) / total;
      const ang = (acc + share / 2) * Math.PI * 2 - Math.PI / 2;
      acc += share;
      h.x = cx + Math.cos(ang) * rx;
      h.y = cy + Math.sin(ang) * ry;
    });
    if (centre) { centre.x = cx; centre.y = cy; }
    items().forEach((n) => {
      const linked = n.hubs.map((id) => hubById[id]).filter(Boolean);
      if (!linked.length) { n.x = -50; n.y = -50; n.vx = n.vy = 0; return; }
      const mx = linked.reduce((s, h) => s + h.x, 0) / linked.length;
      const my = linked.reduce((s, h) => s + h.y, 0) / linked.length;
      n.x = mx + (rand() - 0.5) * 120;
      n.y = my + (rand() - 0.5) * 120;
      n.vx = 0; n.vy = 0;
    });
  }

  function tick() {
    const visible = items().filter((n) => n.hubs.length);
    visible.forEach((n) => {
      n.hubs.forEach((id) => {
        const h = hubById[id];
        const dx = h.x - n.x, dy = h.y - n.y;
        const d = Math.hypot(dx, dy) || 1;
        const rest = h.r + (small ? 16 : 46);
        const f = (d - rest) * 0.004;
        n.vx += (dx / d) * f * 60;
        n.vy += (dy / d) * f * 60;
      });
      n.vx += (W / 2 - n.x) * 0.0004;
      n.vy += (H / 2 - n.y) * 0.0004;
    });
    // Authors lens: a gentle spring along each co-author edge, so the 65
    // collaboration clusters settle into tight clumps on top of the hub
    // anchoring (heavier for pairs that share >1 paper). #1129.
    if (lens === 'authors') {
      coEdges.forEach((e) => {
        const a = e.a, b = e.b;
        if (!nodeVisible(a) || !nodeVisible(b)) return;
        const dx = b.x - a.x, dy = b.y - a.y;
        const d = Math.hypot(dx, dy) || 1;
        const f = (d - 34) * 0.01 * Math.min(2, e.weight);
        const ux = (dx / d) * f * 60, uy = (dy / d) * f * 60;
        a.vx += ux; a.vy += uy;
        b.vx -= ux; b.vy -= uy;
      });
    }
    // O(n²) repulsion. ~530 nodes ≈ 140k pairs/tick — acceptable for a PoC.
    // ponytail: if this visibly chugs, bucket nodes into a uniform spatial
    // grid and only test neighbours within the cutoff radius (√4600 ≈ 68px);
    // that drops the pass to near-linear without changing the settled layout.
    // A phone packs the same dots closer (the spacing scales with `sp`), so
    // each theme reads as a cluster with room between clusters instead of an
    // even carpet of dots from edge to edge.
    const sp = small ? 0.5 : 1;
    const cut = 4600 * sp, push = 24 * sp;
    for (let i = 0; i < visible.length; i++) {
      for (let j = i + 1; j < visible.length; j++) {
        const a = visible[i], b = visible[j];
        let dx = b.x - a.x, dy = b.y - a.y;
        const d2 = dx * dx + dy * dy;
        if (d2 > cut || d2 === 0) continue;
        const d = Math.sqrt(d2);
        const f = push / d2;
        dx /= d; dy /= d;
        a.vx -= dx * f * 60; a.vy -= dy * f * 60;
        b.vx += dx * f * 60; b.vy += dy * f * 60;
      }
    }
    visible.forEach((n) => {
      hubs.forEach((h) => {
        const dx = n.x - h.x, dy = n.y - h.y;
        const d = Math.hypot(dx, dy) || 1;
        const min = h.r + 12;
        if (d < min) { n.x = h.x + (dx / d) * min; n.y = h.y + (dy / d) * min; }
      });
      n.vx *= 0.82; n.vy *= 0.82;
      n.x += n.vx * 0.016; n.y += n.vy * 0.016;
      // A hard clamp at the edge lined nodes up along it and parked single
      // ones in the corners (#2512). A spring inside the margin pushes them
      // back gently, and the clamp only catches what still gets past it.
      const m = 26;
      if (n.x < m) n.vx += (m - n.x) * 1.2; else if (n.x > W - m) n.vx -= (n.x - (W - m)) * 1.2;
      if (n.y < m) n.vy += (m - n.y) * 1.2; else if (n.y > H - m) n.vy -= (n.y - (H - m)) * 1.2;
      n.x = Math.max(4, Math.min(W - 4, n.x));
      n.y = Math.max(4, Math.min(H - 4, n.y));
    });
  }

  // ── Paint ──
  // A message painted across the middle of the stage, in screen space, for
  // the states where the map itself has nothing to say: every edition or
  // every theme toggled off, or the data failing to load. Without it the
  // reader gets a blank rectangle and no account of why.
  function drawNotice(title, hint) {
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = theme.ink;
    ctx.font = '600 15px system-ui, -apple-system, Segoe UI, sans-serif';
    ctx.fillText(title, W / 2, H / 2 - 10);
    if (hint) {
      ctx.fillStyle = theme.muted;
      ctx.font = '13px system-ui, -apple-system, Segoe UI, sans-serif';
      ctx.fillText(hint, W / 2, H / 2 + 14);
    }
    ctx.textAlign = 'start';
    ctx.textBaseline = 'alphabetic';
  }

  function draw() {
    // Clear in screen space, then paint in world space (#1433). Everything
    // below this line keeps working in the layout's own coordinates.
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, W, H);
    if (loadFailed) { drawNotice(t('loadFailed', 'The atlas data could not be loaded.'), t('loadFailedHint', 'Every paper and author on this map is browsable in the Anthology.')); return; }
    // Nothing passes the filters: say so rather than showing a blank stage.
    if (items().length && !items().some(nodeVisible)) {
      drawNotice(lens === 'authors' ? t('emptyAuthors', 'No authors match these filters.') : t('emptyPapers', 'No papers match these filters.'),
        activeEditions.size === 0 ? t('emptyNoEditions', 'Every edition is switched off. Turn one back on to see the map.')
          : activeHubs.size === 0 ? t('emptyNoThemes', 'Every research theme is switched off. Turn one back on to see the map.')
            : t('emptyWiden', 'Widen the editions or themes above to bring the map back.'));
      return;
    }
    ctx.setTransform(dpr * view.k, 0, 0, dpr * view.k, dpr * view.x, dpr * view.y);
    // Semantic zoom (#2512). Positions scale with the view, sizes do not:
    // every radius, stroke and font below is divided by the zoom, so zooming
    // in spreads a cluster apart instead of enlarging it.
    const z = 1 / view.k;
    // Focus = the hovered node, falling back to the Find spotlight (#1154):
    // both light the same neighbourhood and dim the rest.
    const focus = hovered || pinnedHub || spotlight;
    const hoverIds = focus
      ? new Set([focus.id].concat(
          focus.type === 'paper' ? focus.hubs
            : focus.type === 'author' ? focus.hubs.concat(focus.coPeers || [])
            : (focus.members || [])))
      : (spotlightSet ? spotlightSet.ids : null);

    // Edges: node → each of its theme hubs. On a phone they are drawn only
    // for what is lit: 500 hairlines on a 350px stage read as a mesh over the
    // dots, and the clusters already say which hub a node belongs to. The
    // Authors lens keeps its co-author links, drawn separately.
    items().forEach((n) => {
      if (!nodeVisible(n)) return;
      const lit = hoverIds && hoverIds.has(n.id);
      if (small && !lit) return;
      n.hubs.forEach((id) => {
        const h = hubById[id];
        if (!activeHubs.has(id)) return;
        // A spotlight set (author view, find=) lights nodes with no focus node.
        const litEdge = lit && (!focus || focus.type !== 'theme' && focus.type !== 'untagged' || focus.id === id);
        ctx.strokeStyle = hubFill(h);
        ctx.globalAlpha = litEdge ? 0.5 : (hoverIds ? 0.035 : (theme.dark ? 0.14 : 0.11));
        ctx.lineWidth = (litEdge ? 1.3 : 1) * z;
        ctx.beginPath();
        ctx.moveTo(n.x, n.y);
        ctx.quadraticCurveTo((n.x + h.x) / 2 + (n.y - h.y) * 0.08,
          (n.y + h.y) / 2 + (h.x - n.x) * 0.08, h.x, h.y);
        ctx.stroke();
      });
    });
    ctx.globalAlpha = 1;

    // Paper-to-paper edges (#1188, Papers lens, opt-in). The corpus adjacency
    // the landing pages list as "Related in the Anthology": shared authors,
    // panel-mates, shared themes. Drawn under the nodes in a neutral ink so it
    // reads as structure behind the year-coloured dots rather than competing
    // with them, with a heavier stroke for a stronger relationship.
    if (lens === 'papers' && paperEdgesOn) {
      ctx.strokeStyle = theme.subtle;
      paperEdges.forEach((e) => {
        const a = e.a, b = e.b;
        if (!nodeVisible(a) || !nodeVisible(b)) return;
        const lit = hoverIds && hoverIds.has(a.id) && hoverIds.has(b.id);
        ctx.globalAlpha = lit ? 0.85 : (hoverIds ? 0.04 : Math.min(0.42, 0.12 + e.weight * 0.03));
        ctx.lineWidth = (e.weight >= 10 ? 1.6 : 1) * z;
        ctx.beginPath();
        ctx.moveTo(a.x, a.y);
        ctx.lineTo(b.x, b.y);
        ctx.stroke();
      });
      ctx.globalAlpha = 1;
    }

    // Co-author edges, on top of the hub anchoring (Authors lens). Heavier
    // stroke for a pair that shares more than one paper. #1129.
    if (lens === 'authors') {
      coEdges.forEach((e) => {
        const a = e.a, b = e.b;
        if (!nodeVisible(a) || !nodeVisible(b)) return;
        const lit = hoverIds && hoverIds.has(a.id) && hoverIds.has(b.id);
        ctx.strokeStyle = theme.edge;
        ctx.globalAlpha = lit ? 0.9 : (hoverIds ? 0.05 : (e.weight > 1 ? 0.6 : 0.4));
        ctx.lineWidth = (e.weight > 1 ? 1.2 + e.weight * 0.7 : 1) * z;
        ctx.beginPath();
        ctx.moveTo(a.x, a.y);
        ctx.quadraticCurveTo((a.x + b.x) / 2 + (a.y - b.y) * 0.12,
          (a.y + b.y) / 2 + (b.x - a.x) * 0.12, b.x, b.y);
        ctx.stroke();
      });
      ctx.globalAlpha = 1;
    }

    // Nodes.
    items().forEach((n) => {
      if (!nodeVisible(n)) return;
      // Coverage overlay (#1152): with "Abstract on file" on, papers without
      // one fade to background so the recovery gaps show spatially. A hovered
      // node stays bright either way.
      const noAbstract = abstractsOnly && lens === 'papers'
        && n.type === 'paper' && !n.hasAbstract
        && !(focus && focus.id === n.id);
      const dim = (hoverIds && !hoverIds.has(n.id)) || noAbstract;
      // Paper and author dots are a quarter smaller on a phone, to match the
      // tighter spacing above.
      const nr = small && n.type !== 'hub' ? n.r * 0.75 : n.r;
      const r = ((focus && focus.id === n.id) ? nr + 2 : nr) * z;
      // On a phone at the opening zoom the dots step back, so the hubs
      // and their names are what the eye meets first. They come up to full
      // strength once the reader zooms in or lights a neighbourhood.
      const calm = small && n.type !== 'hub' && view.k < 1.8 && !hoverIds;
      const full = calm ? 0.62 : 1;
      ctx.globalAlpha = dim ? 0.14 : full;

      if (n.type === 'author') {
        // Author dot: accent fill, sized by paper count; a collaborator (has a
        // co-author edge) gets a crisp white rim so clusters read as people.
        ctx.beginPath();
        ctx.arc(n.x, n.y, r, 0, Math.PI * 2);
        ctx.fillStyle = n.coCount ? theme.accent : theme.inactive;
        ctx.fill();
        if (n.coCount) {
          ctx.lineWidth = z;
          ctx.strokeStyle = theme.dark ? 'rgba(255,255,255,.5)' : 'rgba(255,255,255,.9)';
          ctx.stroke();
        }
        return;
      }

      const col = paperColour(n);
      if (n.hasPage) {
        // Curated: solid theme-coloured dot with a crisp rim.
        ctx.beginPath();
        ctx.arc(n.x, n.y, r, 0, Math.PI * 2);
        ctx.fillStyle = col;
        ctx.fill();
        ctx.lineWidth = z;
        ctx.strokeStyle = theme.dark ? 'rgba(255,255,255,.5)' : 'rgba(255,255,255,.9)';
        ctx.stroke();
      } else {
        // No page yet: hollow ring, so the gap is legible against solid dots.
        ctx.beginPath();
        ctx.arc(n.x, n.y, r, 0, Math.PI * 2);
        ctx.fillStyle = theme.dark ? 'rgba(255,255,255,.04)' : 'rgba(255,255,255,.5)';
        ctx.fill();
        ctx.lineWidth = 1.4 * z;
        ctx.strokeStyle = col;
        ctx.globalAlpha = dim ? 0.14 : 0.85 * full;
        ctx.stroke();
        ctx.globalAlpha = dim ? 0.14 : full;
      }
      // Published version on record → subtle inner ring.
      // The inner ring is too fine to read on a calm phone map, where it only
      // adds texture. The card still says "Published version".
      if (n.published && !calm) {
        ctx.beginPath();
        ctx.arc(n.x, n.y, Math.max(1.4 * z, r - 2 * z), 0, Math.PI * 2);
        ctx.lineWidth = z;
        ctx.strokeStyle = theme.dark ? 'rgba(10,12,20,.75)' : 'rgba(255,255,255,.95)';
        ctx.stroke();
      }
      // In the new programme (#2527) → dashed accent ring.
      if (n.upcoming) {
        ctx.beginPath();
        ctx.arc(n.x, n.y, r + 3 * z, 0, Math.PI * 2);
        ctx.lineWidth = 1.6 * z;
        ctx.setLineDash([2.5 * z, 2 * z]);
        ctx.strokeStyle = theme.accent;
        ctx.stroke();
        ctx.setLineDash([]);
      }
      // Best Paper Prize → gold ring.
      if (n.prize) {
        ctx.beginPath();
        ctx.arc(n.x, n.y, r + 3 * z, 0, Math.PI * 2);
        ctx.lineWidth = 2 * z;
        ctx.strokeStyle = theme.warning;
        ctx.stroke();
      }
    });
    ctx.globalAlpha = 1;

    // Find spotlight (#1154): a steady accent halo on the found node, in
    // whichever lens carries it.
    if (spotlight && spotlight.type === (lens === 'authors' ? 'author' : 'paper')
        && nodeVisible(spotlight)) {
      ctx.beginPath();
      ctx.arc(spotlight.x, spotlight.y, (spotlight.r + 6) * z, 0, Math.PI * 2);
      ctx.lineWidth = 2.5 * z;
      ctx.strokeStyle = theme.accent;
      ctx.stroke();
    }
    // An author's papers, pinned by clicking their dot on the Authors lens.
    if (spotlightSet && !hovered && lens === 'papers') {
      ctx.lineWidth = 2.5 * z;
      ctx.strokeStyle = theme.accent;
      items().forEach((n) => {
        if (!spotlightSet.ids.has(n.id) || !nodeVisible(n)) return;
        ctx.beginPath();
        ctx.arc(n.x, n.y, (n.r + 5) * z, 0, Math.PI * 2);
        ctx.stroke();
      });
    }

    // Hubs on top.
    hubs.forEach((h) => {
      const dim = (hoverIds && !hoverIds.has(h.id)) || !activeHubs.has(h.id);
      ctx.globalAlpha = dim ? 0.22 : 1;
      ctx.beginPath();
      ctx.arc(h.x, h.y, h.r * z, 0, Math.PI * 2);
      ctx.fillStyle = hubFill(h);
      ctx.fill();
      ctx.textAlign = 'center';
      ctx.font = '700 ' + (small ? 11 : 12) * z + 'px Inter, system-ui, sans-serif';
      ctx.fillStyle = inkOn(ctx.fillStyle);
      ctx.fillText(String(h.count), h.x, h.y + 4 * z);
      ctx.globalAlpha = 1;
    });
    // Labels are laid out in screen space, where the stage edges are.
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    drawHubLabels(hoverIds);
    if (view.k >= TITLE_K) drawTitles(hoverIds);
  }

  // Zoomed in far enough, the dots have room for their names (#2512). Titles
  // go on the visible nodes nearest the middle of the view first, each only
  // where it clears the hub labels and the titles already placed.
  const TITLE_K = 2.5;
  function drawTitles(hoverIds) {
    ctx.textAlign = 'left';
    ctx.font = '500 11px Inter, system-ui, sans-serif';
    const cx = W / 2, cy = H / 2;
    const placed = labelBoxes.slice();
    const near = [];
    items().forEach((n) => {
      if (!nodeVisible(n)) return;
      const x = toScreenX(n.x), y = toScreenY(n.y);
      if (x < 0 || x > W || y < 0 || y > H) return;
      near.push({ n: n, x: x, y: y, d: (x - cx) * (x - cx) + (y - cy) * (y - cy) });
    });
    near.sort((a, b) => a.d - b.d);
    let shown = 0;
    for (const c of near) {
      if (shown >= 40) break;
      const name = c.n.type === 'author' ? c.n.name : c.n.title;
      const text = name.length > 42 ? name.slice(0, 41).trimEnd() + '…' : name;
      const w = ctx.measureText(text).width;
      const x0 = c.x + c.n.r + 5;
      if (x0 + w > W - 6) continue;
      const box = { x0: x0 - 2, x1: x0 + w + 2, y0: c.y - 9, y1: c.y + 5 };
      if (placed.some((b) => box.x0 < b.x1 && box.x1 > b.x0 && box.y0 < b.y1 && box.y1 > b.y0)) continue;
      placed.push(box);
      shown++;
      ctx.globalAlpha = hoverIds && !hoverIds.has(c.n.id) ? 0.3 : 1;
      halo();
      ctx.fillStyle = theme.ink;
      ctx.strokeText(text, x0, c.y + 4);
      ctx.fillText(text, x0, c.y + 4);
    }
    ctx.globalAlpha = 1;
  }

  // Hub labels, placed with the neighbours in mind (#1275). They used to be
  // drawn at a fixed offset under each hub with no collision handling, so
  // around the dense middle of the map one theme's name ran straight through
  // the next and the labels stopped naming anything. The label is the only
  // thing that says which theme a cluster is, so an unreadable one makes the
  // colour meaningless.
  //
  // Two passes, both from the issue's own list and neither needing a layout
  // library (§16.3): each label is offered four positions ordered by where the
  // hub sits relative to the middle of the map, so outer hubs push their text
  // outward, and a label that would land on one already placed tries the next
  // position instead.
  let labelBoxes = [];
  function drawHubLabels(hoverIds) {
    ctx.textAlign = 'center';
    const fs = small ? 10 : 11;
    const lh = fs + 3;
    ctx.font = '600 ' + fs + 'px Inter, system-ui, sans-serif';
    const cx = W / 2, cy = H / 2;
    // The hub circles are obstacles too: a name across another theme's hub
    // hid that hub's count.
    const discs = hubs.map((h) => {
      const x = toScreenX(h.x), y = toScreenY(h.y);
      return { x0: x - h.r, x1: x + h.r, y0: y - h.r, y1: y + h.r };
    });
    // So is the zoom cluster in the bottom-right corner.
    const zoomEl = zoomInBtn && zoomInBtn.parentElement;
    if (zoomEl && zoomEl.offsetWidth) {
      discs.push({ x0: W - zoomEl.offsetWidth - 16, x1: W, y0: H - zoomEl.offsetHeight - 16, y1: H });
    }
    const placed = [];
    const overlaps = (a) => placed.concat(discs).some((b) =>
      a.x0 < b.x1 && a.x1 > b.x0 && a.y0 < b.y1 && a.y1 > b.y0);
    // The stage clips anything past its edge, so a spot that would put any
    // part of the label outside it is not a spot (#2512).
    const inside = (a) => a.x0 >= 2 && a.x1 <= W - 2 && a.y0 >= 2 && a.y1 <= H - 2;
    const maxW = small ? 112 : 150;

    // Biggest hubs first: when something has to give, it should be the theme
    // with three papers rather than the one with seventy.
    hubs.slice().sort((a, b) => b.count - a.count).forEach((h) => {
      // Two lines before an ellipsis: nine of eighteen names used to be cut.
      const lines = wrapLabel(hubLabel(h), maxW, 2);
      // A dot in the hub's colour leads the name, so a label that sits
      // between two hubs still says which one it names.
      const dotW = 10;
      const w = dotW + Math.max.apply(null, lines.map((l) => ctx.measureText(l).width));
      const tall = lines.length * lh;
      const hx = toScreenX(h.x), hy = toScreenY(h.y), hr = h.r;
      // Zoomed in, a hub off the stage has no label: pulled to the edge, the
      // off-stage names piled on top of each other.
      if (hx < -hr || hx > W + hr || hy < -hr || hy > H + hr) return;
      const gap = hr + 6;
      // Each candidate is the box's top-left corner.
      // Under or over the hub, slid sideways to stay on the stage: a hub near
      // the edge lost its name for want of three pixels.
      const cxOf = Math.max(5, Math.min(W - 5 - w, hx - w / 2));
      const below = { x: cxOf, y: hy + gap };
      const above = { x: cxOf, y: hy - gap - tall };
      const right = { x: hx + hr + 8, y: hy - tall / 2 };
      const left = { x: hx - hr - 8 - w, y: hy - tall / 2 };
      const dx = hx - cx, dy = hy - cy;
      const order = Math.abs(dx) > Math.abs(dy)
        ? (dx > 0 ? [right, below, above, left] : [left, below, above, right])
        : (dy > 0 ? [below, right, left, above] : [above, right, left, below]);
      // The corners, as a second choice: on a phone the hubs sit close
      // enough that the four sides were often all taken.
      const k = hr + 4;
      order.push(
        { x: hx + k, y: hy + k }, { x: hx - k - w, y: hy + k },
        { x: hx + k, y: hy - k - tall }, { x: hx - k - w, y: hy - k - tall });
      const boxOf = (c) => ({ x0: c.x - 3, x1: c.x + w + 3, y0: c.y - 2, y1: c.y + tall + 1 });

      let spot = null;
      for (const c of order) {
        const box = boxOf(c);
        if (inside(box) && !overlaps(box)) { spot = c; placed.push(box); break; }
      }
      // Nowhere clear. A big hub keeps its name, pulled inside the stage, and
      // accepts the overlap, because losing it outright is worse. A small one
      // gives way, and the hover card and the panel still name it.
      if (!spot) {
        // A phone has no room for overlapping names at all.
        if (small || h.count < 12) return;
        const c = order.find((o) => inside(boxOf(o))) || order[0];
        spot = { x: Math.max(4, Math.min(W - 4 - w, c.x)), y: Math.max(4, Math.min(H - 4 - tall, c.y)) };
        placed.push(boxOf(spot));
      }
      const dim = (hoverIds && !hoverIds.has(h.id)) || !activeHubs.has(h.id);
      ctx.globalAlpha = dim ? 0.35 : 1;
      halo();
      ctx.textAlign = 'left';
      ctx.fillStyle = theme.muted;
      lines.forEach((l, i) => {
        ctx.strokeText(l, spot.x + dotW, spot.y + fs + i * lh);
        ctx.fillText(l, spot.x + dotW, spot.y + fs + i * lh);
      });
      ctx.beginPath();
      ctx.arc(spot.x + 3.5, spot.y + fs * 0.62, 3.5, 0, Math.PI * 2);
      ctx.fillStyle = hubFill(h);
      ctx.fill();
      ctx.lineWidth = 1.5;
      ctx.strokeStyle = theme.stage;
      ctx.stroke();
    });
    ctx.globalAlpha = 1;
    ctx.textAlign = 'center';
    labelBoxes = placed;
  }

  // A ring of the stage colour under each glyph, so a label that crosses
  // dots and edges stays readable.
  function halo() {
    ctx.strokeStyle = theme.stage;
    ctx.lineWidth = 3;
    ctx.lineJoin = 'round';
  }

  // Greedy word wrap into at most two lines, the second cut with an ellipsis
  // when the name still does not fit.
  function wrapLabel(name, maxW, maxLines) {
    const most = maxLines || 2;
    const words = name.split(' ');
    const lines = [];
    let i = 0;
    while (i < words.length && lines.length < most) {
      let line = words[i++];
      while (i < words.length && ctx.measureText(line + ' ' + words[i]).width <= maxW) line += ' ' + words[i++];
      lines.push(line);
    }
    if (i < words.length) {
      let last = lines.pop() + ' ' + words.slice(i).join(' ');
      while (last.length > 1 && ctx.measureText(last + '…').width > maxW) last = last.slice(0, -1);
      lines.push(last.trimEnd() + '…');
    }
    return lines;
  }


  // ── Interaction ──
  // Pointer coordinates arrive in screen space; the layout lives in world
  // space. Everything that hit-tests or drags converts first (#1433).
  const toWorldX = (px) => (px - view.x) / view.k;
  const toWorldY = (py) => (py - view.y) / view.k;
  const toScreenX = (wx) => wx * view.k + view.x;
  const toScreenY = (wy) => wy * view.k + view.y;

  // A fingertip is about three times the width of a mouse cursor's useful
  // aim, and the dots are the same size either way (#1431). The radius is a
  // screen measurement, so it shrinks in world terms as the map zooms in,
  // which is what makes zooming a way to pick one dot out of a cluster.
  const HIT = coarse ? 22 : 13;

  function nodeAt(px, py) {
    const mx = toWorldX(px), my = toWorldY(py);
    for (const h of hubs) if (Math.hypot(mx - h.x, my - h.y) <= h.r / view.k) return h;
    let best = null, bd = HIT / view.k;
    for (const n of items()) {
      if (!nodeVisible(n)) continue;
      const d = Math.hypot(mx - n.x, my - n.y);
      if (d < bd) { bd = d; best = n; }
    }
    return best;
  }

  // Zoom about a fixed screen point, so the map grows under the cursor (or
  // the centre, for the buttons) rather than sliding away from it.
  function zoomTo(k, px, py) {
    const next = Math.max(MIN_K, Math.min(MAX_K, k));
    if (next === view.k) return;
    const wx = toWorldX(px), wy = toWorldY(py);
    view.k = next;
    view.x = px - wx * next;
    view.y = py - wy * next;
    clampView();
    unpin();
    syncTouchAction();
    updateZoomUi();
    draw();
  }

  // Keep the layout from being panned off into empty space: at k=1 the view
  // is locked to the stage, and beyond that the world edges stay outside it.
  function clampView() {
    const maxX = 0, minX = W - W * view.k;
    const maxY = 0, minY = H - H * view.k;
    view.x = Math.min(maxX, Math.max(minX, view.x));
    view.y = Math.min(maxY, Math.max(minY, view.y));
  }

  function resetView() {
    view.k = 1; view.x = 0; view.y = 0;
    unpin();
    syncTouchAction();
    updateZoomUi();
    // Dragged hubs are part of "the view I have made", so a reset puts the
    // layout back too, but only when a hub has actually been moved (#1434).
    if (hubsMoved) { hubsMoved = false; seedPositions(); reheat(200); }
    else draw();
  }

  // Zoomed out, the map is one block of a phone screen and a swipe belongs to
  // the page (#1428). Zoomed in, the reader is inside the map and the same
  // swipe should pan it. touch-action is read when a gesture starts, so
  // flipping it on a zoom change is safe.
  function syncTouchAction() {
    canvas.style.touchAction = view.k > 1 ? 'none' : '';
  }

  function updateZoomUi() {
    if (zoomOutBtn) zoomOutBtn.disabled = view.k <= MIN_K;
    if (zoomInBtn) zoomInBtn.disabled = view.k >= MAX_K;
    if (zoomResetBtn) zoomResetBtn.hidden = view.k === MIN_K && !hubsMoved;
  }

  function unpin() {
    if (!pinned) return;
    pinned = null;
    card.classList.remove('is-pinned');
    showCard(null);
  }

  // The "go" line is a real link, so a card pinned by a tap can be tapped
  // through (#1431). On a mouse the card is pointer-events:none and the
  // canvas click does the navigating, so this is inert there.
  function addGo(parent, text, href) {
    if (!href) return addEl(parent, 'go', text);
    const a = document.createElement('a');
    a.className = 'go';
    a.href = href;
    a.textContent = text;
    parent.append(a);
    return a;
  }

  function addEl(parent, cls, text) {
    const el = document.createElement('div');
    if (cls) el.className = cls;
    if (text != null) el.textContent = text;
    parent.append(el);
    return el;
  }

  // Every pointer move used to rebuild the card from scratch, a dozen DOM
  // nodes and a layout read per mouse event (#2507). The same node only moves.
  let cardFor = null;
  function showCard(node, mx, my) {
    if (!node) { cardFor = null; card.classList.remove('is-on'); card.setAttribute('aria-hidden', 'true'); return; }
    if (node === cardFor && card.classList.contains('is-on')) { placeCard(mx, my); return; }
    cardFor = node;
    card.replaceChildren();

    if (node.type === 'theme' || node.type === 'untagged') {
      // The reader's language for the theme name and the noun (#2511).
      addEl(card, 'nm', hubLabel(node));
      addEl(card, 'meta', node.count + ' '
        + (lens === 'authors' ? (node.count === 1 ? t('author', 'author') : t('authors', 'authors'))
                              : (node.count === 1 ? t('paper', 'paper') : t('papers', 'papers'))));
    } else if (node.type === 'author') {
      addEl(card, 'nm', node.name);
      const bits = [node.paperCount + ' ' + (node.paperCount === 1 ? t('paper', 'paper') : t('papers', 'papers'))];
      if (node.years.length) bits.push(node.years.slice().sort((a, b) => a - b).join(', '));
      addEl(card, 'meta', bits.join(' · '));
      if (node.hubs.length) {
        const pills = addEl(card, 'pills');
        node.hubs.slice(0, 3).forEach((id) => {
          const h = hubById[id];
          const s = document.createElement('span');
          s.className = 'pill';
          // Same rule as the filter chips: theme colour on the dot, label on
          // the card's own ink token.
          s.style.setProperty('--chip-dot', hubFill(h));
          s.textContent = hubLabel(h);
          pills.append(s);
        });
        if (node.hubs.length > 3) {
          const s = document.createElement('span'); s.className = 'pill is-plain';
          s.textContent = '+' + (node.hubs.length - 3);
          pills.append(s);
        }
      }
      if (node.coCount) {
        const names = node.coPeerNodes.map((c) => c.name);
        const shown = names.slice(0, 4).join(', ') + (names.length > 4 ? ', +' + (names.length - 4) : '');
        addEl(card, 'coauth', fill(t('cardWith', 'With {names}'), { names: shown }));
      }
      if (node.paperIdx && node.paperIdx.length) {
        addEl(card, 'go', fill(t('cardMapPapers', '{verb} to map their papers →'),
          { verb: coarse ? t('cardTapAgain', 'Tap again') : t('cardClick', 'Click') }));
      }
    } else {
      addEl(card, 'nm', node.title);
      const who = node.authors.length
        ? node.authors.slice(0, 3).join(', ') + (node.authors.length > 3 ? ' +' + (node.authors.length - 3) : '')
        : '';
      addEl(card, 'meta', [who, node.year].filter(Boolean).join(' · '));
      if (node.panel) addEl(card, 'panel', node.panel);
      if (node.hubs.length) {
        const pills = addEl(card, 'pills');
        node.hubs.slice(0, 3).forEach((id) => {
          const h = hubById[id];
          const s = document.createElement('span');
          s.className = 'pill';
          // Same rule as the filter chips: theme colour on the dot, label on
          // the card's own ink token.
          s.style.setProperty('--chip-dot', hubFill(h));
          s.textContent = hubLabel(h);
          pills.append(s);
        });
        if (node.hubs.length > 3) {
          const s = document.createElement('span'); s.className = 'pill is-plain';
          s.textContent = '+' + (node.hubs.length - 3);
          pills.append(s);
        }
      }
      if (node.prize || node.published || node.upcoming) {
        const b = addEl(card, 'badges');
        if (node.upcoming && upcoming) { const s = document.createElement('span'); s.className = 'badge-new'; s.textContent = fill(t('cardUpcoming', 'New: {edition} programme'), { edition: upcoming.label }); b.append(s); }
        if (node.prize) { const s = document.createElement('span'); s.className = 'badge-prize'; s.textContent = t('cardPrize', '★ Best Paper Prize'); b.append(s); }
        if (node.published) { const s = document.createElement('span'); s.className = 'badge-pub'; s.textContent = t('cardPublished', 'Published version'); b.append(s); }
      }
      if (node.hasPage) addGo(card, coarse ? t('cardReadPaper', 'Read this paper →') : t('cardReadMore', 'Read more →'), node.url);
    }
    placeCard(mx, my);
  }

  function placeCard(mx, my) {
    const stage = canvas.parentElement.getBoundingClientRect();
    // Flip the card off whichever edge it would otherwise run past. The stage
    // is overflow:hidden, so an unflipped card loses the theme pills and the
    // "Read more" line to the crop. Vertical flip fixed in #1428, horizontal
    // in #1434, where the card used to clamp and sit on top of its own dot.
    const ch = card.offsetHeight, cw = card.offsetWidth;
    const right = mx + 16;
    const left = right + cw > stage.width - 8 ? mx - 16 - cw : right;
    const below = my - 14;
    const top = below + ch > stage.height - 8 ? my - 10 - ch : below;
    card.style.left = Math.max(8, left) + 'px';
    card.style.top = Math.max(8, top) + 'px';
    card.classList.add('is-on');
    card.setAttribute('aria-hidden', 'false');
  }

  canvas.addEventListener('pointermove', (e) => {
    const r = canvas.getBoundingClientRect();
    const mx = e.clientX - r.left, my = e.clientY - r.top;
    if (draggingHub) {
      draggingHub.x = toWorldX(mx); draggingHub.y = toWorldY(my);
      hubsMoved = true; gestureMoved = true; updateZoomUi(); draw();
      return;
    }
    if (panning) {
      view.x = panning.ox + (mx - panning.sx);
      view.y = panning.oy + (my - panning.sy);
      if (Math.hypot(mx - panning.sx, my - panning.sy) > 4) gestureMoved = true;
      clampView(); draw();
      return;
    }
    // A pinned card belongs to a tap, not to whatever the pointer passes over
    // afterwards, so hover stops driving the card while one is up (#1431).
    if (pinned) return;
    hovered = nodeAt(mx, my);
    // Escape dismissed this card: keep it shut until the pointer reaches another node.
    if (hovered && hovered === escDismissed) hovered = null; else escDismissed = null;
    canvas.classList.toggle('is-link', !!(hovered && (hovered.type === 'paper' || hovered.type === 'author') && hovered.url));
    showCard(hovered, mx, my);
    draw();
  });
  // A hover card closes on Escape without moving the pointer (RGAA 10.13,
  // WCAG 1.4.13). The pinned card has its own Escape on the canvas.
  var escDismissed = null;
  document.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape' || pinned || !hovered) return;
    escDismissed = hovered; hovered = null; showCard(null); draw();
  });
  canvas.addEventListener('pointerleave', () => {
    if (pinned) return;
    hovered = null; showCard(null); draw();
  });
  canvas.addEventListener('pointerdown', (e) => {
    const r = canvas.getBoundingClientRect();
    const mx = e.clientX - r.left, my = e.clientY - r.top;
    const n = nodeAt(mx, my);
    gestureMoved = false;
    if (n && (n.type === 'theme' || n.type === 'untagged')) {
      draggingHub = n; canvas.setPointerCapture(e.pointerId);
      return;
    }
    // Empty canvas drags the view (#1433). Starting a pan on a node would
    // make a dot impossible to click, so nodes are left alone.
    if (!n) {
      panning = { sx: mx, sy: my, ox: view.x, oy: view.y };
      canvas.setPointerCapture(e.pointerId);
    }
  });
  // A touch the browser takes over (a scroll, a system gesture) ends in
  // pointercancel with no pointerup, which left a hub glued to the finger or
  // the view panning on the next move (#2507).
  function endGesture() { draggingHub = null; panning = null; }
  canvas.addEventListener('pointercancel', endGesture);
  canvas.addEventListener('lostpointercapture', () => { if (draggingHub || panning) endGesture(); });
  canvas.addEventListener('pointerup', (e) => {
    if (draggingHub) {
      const hub = draggingHub;
      draggingHub = null;
      // A hub that was pressed and released without moving is a click, and a
      // click on the labelled circles that organise the map used to do
      // nothing at all, on every device (#1465).
      if (!gestureMoved) {
        if (pinnedHub === hub) closeHubPanel(); else openHubPanel(hub);
      }
      return;
    }
    if (panning) {
      panning = null;
      if (gestureMoved) return;
    }
    const r = canvas.getBoundingClientRect();
    const n = nodeAt(e.clientX - r.left, e.clientY - r.top);
    // Touch has no hover, so a tap used to navigate off the page before the
    // card it opened could be read, and a fingertip on a dense cluster often
    // opened the wrong paper. The first tap pins the card, the second acts
    // on it (#1431).
    if (coarse && n && n !== pinned && (n.type === 'paper' || n.type === 'author')) {
      pinned = n;
      hovered = n;
      card.classList.add('is-pinned');
      showCard(n, toScreenX(n.x), toScreenY(n.y));
      // The card is a canvas overlay, so nothing announces it on its own.
      announce(cardText());
      draw();
      return;
    }
    unpin();
    // Author (#1190): stay on the map and show their papers, rather than
    // navigating away. Papers still follow their link.
    if (n && n.type === 'author' && n.paperIdx && n.paperIdx.length) { showAuthorPapers(n); return; }
    if (n && n.type === 'paper' && n.url) { location.href = n.url; return; }
    if (!n) closeHubPanel();
    // Clicking empty canvas clears a pinned spotlight.
    if (!n && (spotlightSet || spotlight)) {
      spotlightSet = null; spotlight = null;
      if (findEl) findEl.value = '';
      syncUrl(); draw();
    }
  });

  // ── Keyboard (#1646) ─────────────────────────────────────────────────────
  // The canvas is one tab stop, and the arrow keys walk the current view in
  // the same order the list under the map uses. Everything here reuses the
  // pointer path's machinery: `pinned` is the cursor, so the node draws with
  // the ring a tap already gives it, showCard() renders the same card, and
  // announce() pushes it to the live region #1446 added.
  let keyIdx = -1;

  function keyMoveTo(idx) {
    const set = visibleSorted();
    if (!set.length) {
      keyIdx = -1;
      announce(t('kbdEmpty', 'No papers or authors in this view.'));
      return;
    }
    keyIdx = Math.max(0, Math.min(set.length - 1, idx));
    const n = set[keyIdx];
    pinned = n;
    hovered = n;
    card.classList.add('is-pinned');
    bringIntoView(n);
    showCard(n, toScreenX(n.x), toScreenY(n.y));
    announce(cardText() + ' · ' + fill(t('kbdPosition', '{i} of {n}'), { i: keyIdx + 1, n: set.length }));
    draw();
  }

  // Zoomed in, the cursor can land on a node that is off the stage. Pan so it
  // is centred rather than silently moving to something nobody can see. At
  // k=1 clampView locks the view to the stage, so this is a no-op there.
  function bringIntoView(n) {
    const sx = toScreenX(n.x), sy = toScreenY(n.y);
    const m = 40;
    if (sx >= m && sx <= W - m && sy >= m && sy <= H - m) return;
    view.x += W / 2 - sx;
    view.y += H / 2 - sy;
    clampView();
  }

  canvas.addEventListener('keydown', (e) => {
    const step = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key];
    if (step) {
      e.preventDefault();
      keyMoveTo(keyIdx === -1 ? (step > 0 ? 0 : visibleSorted().length - 1) : keyIdx + step);
      return;
    }
    if (e.key === 'Home') { e.preventDefault(); keyMoveTo(0); return; }
    if (e.key === 'End') { e.preventDefault(); keyMoveTo(visibleSorted().length - 1); return; }
    if (e.key === 'Enter' || e.key === ' ') {
      if (keyIdx === -1) { e.preventDefault(); keyMoveTo(0); return; }
      const n = visibleSorted()[keyIdx];
      if (!n) return;
      e.preventDefault();
      // Same two outcomes the pointer path has: an author opens their papers
      // in place (#1190), a paper follows its link.
      if (n.type === 'author' && n.paperIdx && n.paperIdx.length) { unpin(); showAuthorPapers(n); keyIdx = -1; return; }
      if (n.type === 'paper' && n.url) location.href = n.url;
      return;
    }
    if (e.key === 'Escape' && pinned) {
      e.preventDefault();
      unpin(); keyIdx = -1; hovered = null; announce(''); draw();
    }
  });

  // A cursor left behind on blur would draw as a selection nobody is on.
  canvas.addEventListener('blur', () => {
    if (keyIdx === -1) return;
    keyIdx = -1; unpin(); hovered = null; draw();
  });

  // A filter change reshuffles the set, so an index into the old one is
  // meaningless. renderList runs on every such change.
  function resetKeyCursor() { keyIdx = -1; }

  // Wheel zoom about the cursor, held behind a modifier. An unconditional
  // preventDefault here turned 640px of the page into a desktop scroll trap:
  // a trackpad flick that happened to cross the map zoomed it instead of
  // scrolling past it, which is the same complaint as the phone trap the
  // touch-action fix cured. A trackpad pinch arrives as ctrlKey, so pinching
  // works as it reads, and the buttons cover everyone else.
  canvas.addEventListener('wheel', (e) => {
    if (!e.ctrlKey && !e.metaKey) return; // plain scroll belongs to the page
    e.preventDefault();
    const r = canvas.getBoundingClientRect();
    zoomTo(view.k * Math.exp(-e.deltaY * 0.0015), e.clientX - r.left, e.clientY - r.top);
  }, { passive: false });

  // Copy-link (#1445). Same shape as the BibTeX copy on a paper page: the
  // async clipboard where it exists, a hidden textarea and execCommand where
  // it does not, and the button itself as the confirmation. On a touchscreen
  // the OS share sheet is the gesture people reach for, so it goes first.
  function flashShare(text) {
    if (!shareBtnEl) return;
    // The resting label is read once, so a second press inside the window no
    // longer leaves "Copied" behind as the label (#2507).
    if (!shareBtnEl.dataset.rest) shareBtnEl.dataset.rest = shareBtnEl.textContent;
    clearTimeout(flashShare.timer);
    shareBtnEl.textContent = text;
    announce(text); // the label swap alone is not announced (RGAA 7.5)
    flashShare.timer = setTimeout(() => { shareBtnEl.textContent = shareBtnEl.dataset.rest; }, 1600);
  }

  function fallbackCopy(text) {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.setAttribute('readonly', '');
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.select();
    try { document.execCommand('copy'); flashShare(t('shareCopied', 'Copied')); } catch (e) { /* no-op */ }
    document.body.removeChild(ta);
  }

  if (shareBtnEl) {
    shareBtnEl.addEventListener('click', () => {
      const url = location.href;
      if (coarse && navigator.share) {
        navigator.share({ title: document.title, url: url }).catch(() => {});
        return;
      }
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(url).then(() => flashShare(t('shareCopied', 'Copied')), () => fallbackCopy(url));
      } else {
        fallbackCopy(url);
      }
    });
  }

  if (hubCloseEl) hubCloseEl.addEventListener('click', closeHubPanel);
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && pinnedHub) closeHubPanel();
  });

  if (zoomInBtn) zoomInBtn.addEventListener('click', () => zoomTo(view.k * 1.6, W / 2, H / 2));
  if (zoomOutBtn) zoomOutBtn.addEventListener('click', () => zoomTo(view.k / 1.6, W / 2, H / 2));
  if (zoomResetBtn) zoomResetBtn.addEventListener('click', resetView);

  // ── Controls ──
  function chip(label, pressed, onClick, bg) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'atlas-chip';
    // The series colour goes on the chip's dot, not its fill. A saturated fill
    // with white text failed WCAG AA on most chips in both themes; the label
    // now wears the surface ink token and the dot carries identity.
    if (bg) b.style.setProperty('--chip-dot', bg); else b.classList.add('is-plain');
    b.textContent = label;
    b.setAttribute('aria-pressed', pressed ? 'true' : 'false');
    b.addEventListener('click', () => onClick(b));
    return b;
  }

  let animFrames = 0;
  function reheat(frames) {
    if (reduceMotion) { for (let i = 0; i < 360; i++) tick(); draw(); return; }
    const wasRunning = animFrames > 0;
    animFrames = frames;
    if (wasRunning) return;
    (function loop() {
      tick(); draw();
      if (--animFrames > 0) requestAnimationFrame(loop);
    })();
  }

  // ── URL state (#1151) ────────────────────────────────────────────────────
  // lens / years / themes / collab mirrored into the query string (same
  // pattern as the by-paper Event filter), so the Anthology and anyone
  // sharing a link can deep-link a filtered view of the map. Only
  // non-default state is written, so the bare URL stays canonical.
  // Filter disclosure summary (#1191): on phones the rows are collapsed, so
  // the summary has to say whether anything is filtering.
  const bulkRefreshers = [];   // All/None buttons that follow the chip state (#1442)

  // Everything on the page that follows the current view. syncUrl calls it on
  // every interaction, and boot calls it too, which matters: a deep-linked
  // filtered view (?editions=2026) never goes through an interaction, and
  // arrived with the copy-link row still hidden until this moved here.
  function updateFilterSummary() {
    if (shareRowEl) shareRowEl.hidden = !viewIsFiltered();
    renderList();
    syncTimeControl();
    const eds = activeEditions.size, ths = activeHubs.size;
    const all = eds === editions.length && ths === hubs.length;
    if (filtersSummaryEl) {
      filtersSummaryEl.textContent = all
        ? t('filtersLabel', 'Filters')
        : fill(t('filtersCounts', 'Filters · {editions}/{editionsTotal} editions, {themes}/{themesTotal} themes'),
          // Themes counted without the Untagged hub, which is not one of the
          // seventeen the rest of the site names (#2506).
          { editions: eds, editionsTotal: editions.length,
            themes: hubs.filter((h) => h.type === 'theme' && activeHubs.has(h.id)).length,
            themesTotal: hubs.filter((h) => h.type === 'theme').length });
    }
    // The hint tells a reader what is behind the disclosure. Once the label
    // reports a count it has already told them, so the hint gets out of the way.
    if (filtersHintEl) filtersHintEl.hidden = !all;
    // The summary is the only filter control visible while the rows are
    // collapsed, so the way out of a filtered view belongs beside the count.
    if (filtersClearEl) filtersClearEl.hidden = all;
    bulkRefreshers.forEach((fn) => fn());
  }

  // "Is this still the default map?" Drives the copy-link row: a button that
  // copies the bare URL of the page you are already on is noise.
  // A theme page arriving on its own theme is that page's plain view: its
  // address already links to it, so Copy link and Clear stay out of sight.
  function atThemePageDefault() {
    if (!pageThemeName || activeHubs.size !== 1) return false;
    const only = hubs.find((h) => activeHubs.has(h.id));
    return !!only && only.name === pageThemeName
      && lens === 'papers' && activeEditions.size === editions.length
      && !collabOnly && !abstractsOnly && !paperEdgesOn && !bridge
      && (!pinnedHub || pinnedHub.name === pageThemeName)
      && !spotlightSet && !spotlight;
  }

  function viewIsFiltered() {
    if (atThemePageDefault()) return false;
    return lens !== 'papers'
      || activeEditions.size !== editions.length
      || activeHubs.size !== hubs.length
      || collabOnly || abstractsOnly || paperEdgesOn || !!bridge || !!pinnedHub
      || !!spotlightSet || !!spotlight;
  }

  // The text twin of whatever the map is currently showing (#1446). Rebuilt
  // from the same nodeVisible() the canvas paints with, so the two cannot
  // disagree, and capped, because a view nobody has narrowed holds 500 papers.
  function cell(row, text, href) {
    const td = document.createElement('td');
    if (href) {
      const a = document.createElement('a');
      a.href = href;
      a.textContent = text;
      td.append(a);
    } else {
      td.textContent = text;
    }
    row.append(td);
    return td;
  }

  // The current view in the order a reader meets it. The list under the map
  // and the keyboard cursor (#1646) walk the same sequence, so tabbing to the
  // canvas and pressing an arrow lands where the list says it should.
  function visibleSorted() {
    const visible = items().filter(nodeVisible);
    return lens === 'authors'
      ? visible.slice().sort((a, b) => a.name.localeCompare(b.name))
      : visible.slice().sort((a, b) => (b.year || 0) - (a.year || 0)
        || String(a.title).localeCompare(String(b.title)));
  }

  var listRenderedOnce; // var, no initialiser: renderList can run during init, before this line
  function renderList() {
    resetKeyCursor();
    if (!listItemsEl) return;
    const sorted = visibleSorted();
    // The table arrives rendered, holding the unfiltered corpus, so the map's
    // text twin is there with scripting off (#1496). From here the script
    // rewrites the same tbody as the view narrows.
    if (listHeadEl) {
      const head = document.createElement('tr');
      (lens === 'authors'
        ? [t('colAuthor', 'Author'), t('colPapers', 'Papers')]
        : [t('colPaper', 'Paper'), t('colAuthors', 'Authors'), t('colYear', 'Year')]).forEach((h) => {
        const th = document.createElement('th');
        th.scope = 'col';
        th.textContent = h;
        head.append(th);
      });
      listHeadEl.replaceChildren(head);
    }
    listItemsEl.replaceChildren();
    sorted.slice(0, LIST_CAP).forEach((n) => {
      const row = document.createElement('tr');
      if (n.type === 'author') {
        cell(row, n.name, n.url);
        cell(row, String(n.paperCount));
      } else {
        cell(row, n.title, n.url);
        cell(row, n.authors && n.authors.length ? n.authors.join(', ') : '');
        cell(row, n.year ? String(n.year) : '');
      }
      listItemsEl.append(row);
    });
    const noun = lens === 'authors'
      ? (sorted.length === 1 ? t('author', 'author') : t('authors', 'authors'))
      : (sorted.length === 1 ? t('paper', 'paper') : t('papers', 'papers'));
    if (listSummaryEl) {
      listSummaryEl.textContent = fill(t('listSummary', 'Browse this view as a list ({count} {noun})'),
        { count: sorted.length, noun: noun });
    }
    // A filter or lens change is silent on the canvas, so say how many are left
    // (RGAA 7.5). Not on first paint, and appended when the same change has
    // just announced something else ("Filters cleared…").
    const countText = fill(t('liveCount', '{count} {noun} in this view.'), { count: sorted.length, noun: noun });
    if (listRenderedOnce) {
      if (Date.now() - announcedAt < 100 && liveEl && liveEl.textContent) liveEl.textContent += ' ' + countText;
      else announce(countText);
    }
    listRenderedOnce = true;
    if (listMoreEl) {
      const over = sorted.length > LIST_CAP;
      listMoreEl.hidden = !over;
      listMoreEl.textContent = over
        ? fill(t('listMore', 'Showing the first {cap} of {count}. Narrow the editions or themes to see the rest here.'),
          { cap: LIST_CAP, count: sorted.length })
        : '';
    }
  }

  function syncUrl() {
    updateFilterSummary();
    if (!window.history || !history.replaceState) return;
    const url = new URL(location.href);
    const sp = url.searchParams;
    if (lens !== 'papers') sp.set('lens', lens); else sp.delete('lens');
    sp.delete('upcoming'); // expanded into editions= on load (#2527)
    if (activeEditions.size && activeEditions.size !== editions.length) {
      sp.set('editions', editions.filter((e) => activeEditions.has(e.key)).map((e) => e.key).join(','));
    } else sp.delete('editions');
    if (activeHubs.size && activeHubs.size !== hubs.length) {
      sp.set('themes', hubs.filter((h) => activeHubs.has(h.id)).map((h) => h.name).join(','));
    } else sp.delete('themes');
    if (collabOnly) sp.set('collab', '1'); else sp.delete('collab');
    if (abstractsOnly) sp.set('abstracts', '1'); else sp.delete('abstracts');
    if (paperEdgesOn) sp.set('links', '1'); else sp.delete('links');
    if (bridge) sp.set('bridge', bridge.a.name + '|' + bridge.b.name); else sp.delete('bridge');
    // An open theme panel is the densest thing on the page and was the one
    // piece of view state a link could not carry (#1473). `theme` opens a
    // panel, `themes` filters the map: different jobs, and they compose.
    if (pinnedHub) sp.set('theme', pinnedHub.name); else sp.delete('theme');
    if (spotlightSet) { sp.set('author', spotlightSet.label); sp.delete('find'); }
    else if (spotlight && findEl && findEl.value.trim()) { sp.set('find', findEl.value.trim()); sp.delete('author'); }
    else { sp.delete('find'); sp.delete('author'); }
    // A theme page showing its own theme is that page's plain view, and its
    // clean address is the one with the share card (#2506). Writing
    // ?themes=X&theme=X there gave a reader a worse URL to copy.
    if (atThemePageDefault()) { sp.delete('themes'); sp.delete('theme'); }
    history.replaceState(null, '', url.pathname + url.search + url.hash);
  }

  // Restore filters from the URL on load. Unknown years/themes are ignored;
  // an empty match leaves the default (everything shown). Returns 'authors'
  // when the lens param asks for the Authors lens, so boot can switch after
  // the initial build.
  function applyUrlState() {
    let sp;
    try { sp = new URL(location.href).searchParams; } catch (e) { return null; }
    // `editions=` is the native param; a bare `years=` from an older link is
    // honoured by expanding each year to every edition inside it.
    const known = new Set(editions.map((e) => e.key));
    const wantedEds = (sp.get('editions') || '').split(',').filter((k) => known.has(k));
    (sp.get('years') || '').split(',').map(Number).forEach((y) => {
      editions.forEach((e) => { if (e.year === y) wantedEds.push(e.key); });
    });
    // ?upcoming=1 (#2527): the papers of the programme still ahead, which is
    // the edition filter set to that one edition.
    if (sp.get('upcoming') === '1' && upcoming && known.has(upcoming.key)) wantedEds.push(upcoming.key);
    if (wantedEds.length) { activeEditions.clear(); wantedEds.forEach((k) => activeEditions.add(k)); }
    // Theme pages (#1255) pre-filter from the page itself rather than the URL,
    // so /anthology-atlas/theme/<slug>.html arrives already filtered instead of
    // flashing the whole corpus first. A ?themes= param still wins, so a link
    // shared off a theme page with extra filtering behaves as the sharer left it.
    const shell = document.querySelector('.atlas-shell[data-atlas-theme]');
    const pageTheme = shell ? shell.getAttribute('data-atlas-theme') : '';
    const wantedParam = (sp.get('themes') || '').split(',').map((s) => s.trim()).filter(Boolean);
    const wanted = wantedParam.length ? wantedParam : (pageTheme ? [pageTheme] : []);
    const ids = hubs.filter((h) => wanted.indexOf(h.name) !== -1).map((h) => h.id);
    if (ids.length) { activeHubs.clear(); ids.forEach((id) => activeHubs.add(id)); }
    collabOnly = sp.get('collab') === '1';
    abstractsOnly = sp.get('abstracts') === '1';
    paperEdgesOn = sp.get('links') === '1';
    // A shared bridge link (#1468) opens on the intersection itself.
    const pair = (sp.get('bridge') || '').split('|').map((x) => x.trim()).filter(Boolean);
    if (pair.length === 2) {
      const a = hubs.find((h) => h.name === pair[0]);
      const b = hubs.find((h) => h.name === pair[1]);
      // Set now so the first paint is already the intersection, and remember
      // it so boot can open the panel that explains why the map is this
      // sparse. A deep link never goes through the click that would have
      // opened it.
      if (a && b && a !== b) { bridge = { a: a, b: b }; pendingBridge = { a: a, b: b }; }
    }
    // A theme page (#1255) arrives pre-filtered to its own theme, and its
    // panel is exactly what that page is about, so it opens by default there.
    const wantedPanel = sp.get('theme') || pageTheme;
    if (wantedPanel && !pendingBridge) {
      const h = hubs.find((x) => x.name === wantedPanel);
      if (h) pendingHub = h;
    }
    return sp.get('lens') === 'authors' ? 'authors' : null;
  }

  // "All" and "None" for a chip row (#1442). They reuse the plain chip style
  // (no colour dot, no pressed state) because they name no series: they are
  // actions, not a filter that can be on or off.
  function buildBulk(host, apply, isAll, isNone) {
    if (!host) return function () {};
    const all = document.createElement('button');
    const none = document.createElement('button');
    [all, none].forEach((b) => { b.type = 'button'; b.className = 'atlas-chip is-plain'; });
    all.textContent = t('bulkAll', 'All');
    none.textContent = t('bulkNone', 'None');
    const refresh = function () { all.disabled = isAll(); none.disabled = isNone(); };
    all.addEventListener('click', () => { apply(true); refresh(); });
    none.addEventListener('click', () => { apply(false); refresh(); });
    host.append(all, none);
    refresh();
    return refresh;
  }

  // Every chip in a row set at once, with the pressed state on each button
  // brought along, since the chips are the readable record of the filter.
  function setAllChips(host, set, keys, on) {
    if (on) keys.forEach((k) => set.add(k)); else set.clear();
    if (host) {
      host.querySelectorAll('.atlas-chip[aria-pressed]').forEach((b) => {
        b.setAttribute('aria-pressed', on ? 'true' : 'false');
      });
    }
    syncUrl();
    draw();
  }

  function buildEditionChips() {
    // One chip per edition (#1153), newest first, coloured by its calendar
    // year (node colour stays on the year ramp, so a joint event's chip
    // shares its year's hue). The full edition name rides on the tooltip.
    editions.forEach((e) => {
      const b = chip(e.short, activeEditions.has(e.key), (bb) => {
        if (activeEditions.has(e.key)) activeEditions.delete(e.key); else activeEditions.add(e.key);
        bb.setAttribute('aria-pressed', activeEditions.has(e.key) ? 'true' : 'false');
        syncUrl();
        draw();
      });
      b.dataset.edition = e.key;
      b.title = e.label + ' · ' + e.count + ' ' + (e.count === 1 ? t('paper', 'paper') : t('papers', 'papers'));
      yearsEl.appendChild(b);
    });
  }

  function buildThemeChips() {
    hubs.forEach((h) => {
      const b = chip(
        hubLabel(h),
        activeHubs.has(h.id),
        (bb) => {
          if (activeHubs.has(h.id)) activeHubs.delete(h.id); else activeHubs.add(h.id);
          bb.setAttribute('aria-pressed', activeHubs.has(h.id) ? 'true' : 'false');
          syncUrl();
          draw();
        },
        hubFill(h));
      // The hub panel filters the map from the canvas (#1465), so the chips
      // have to be addressable from outside their own click handler.
      b.dataset.hub = h.id;
      themesEl.appendChild(b);
    });
  }

  // Reflect activeHubs back onto the theme chips. They are the readable record
  // of the filter, so anything that changes the set has to bring them along.
  function syncEditionChips() {
    if (!yearsEl) return;
    yearsEl.querySelectorAll('.atlas-chip[data-edition]').forEach((b) => {
      b.setAttribute('aria-pressed', activeEditions.has(b.dataset.edition) ? 'true' : 'false');
    });
  }

  function syncThemeChips() {
    if (!themesEl) return;
    themesEl.querySelectorAll('.atlas-chip[data-hub]').forEach((b) => {
      b.setAttribute('aria-pressed', activeHubs.has(b.dataset.hub) ? 'true' : 'false');
    });
  }

  function buildLensChips() {
    [['papers', t('lensPapers', 'Papers')], ['authors', t('lensAuthors', 'Authors')]].forEach(([v, label]) => {
      // No dot: the lens pair is a mode switch, not a series, so it reads as a
      // plain segmented control and the pressed state carries the selection.
      const b = chip(label, v === lens, () => switchLens(v));
      b.dataset.lens = v;
      lensEl.appendChild(b);
    });
  }

  // ── Find and spotlight (#1154) ───────────────────────────────────────────
  // A native datalist over every author name and paper title (both are
  // already client-side in the atlas JSON). Picking or typing a match pins a
  // spotlight: the node gets an accent halo, its neighbourhood lights the
  // same way hover does, and the query mirrors into the URL (find=) so a
  // found node is shareable. Clearing the field clears the spotlight.
  function buildFindOptions() {
    if (!findListEl) return;
    const frag = document.createDocumentFragment();
    const seen = new Set();
    authors.concat(papers).forEach((n) => {
      const label = n.type === 'author' ? n.name : n.title;
      if (!label || seen.has(label)) return;
      seen.add(label);
      const o = document.createElement('option');
      o.value = label;
      frag.appendChild(o);
    });
    findListEl.appendChild(frag);
  }

  function resolveFind(q) {
    const s = String(q || '').trim().toLowerCase();
    if (!s) return null;
    const eq = (v) => String(v || '').toLowerCase() === s;
    const has = (v) => String(v || '').toLowerCase().indexOf(s) !== -1;
    // A whole word beats a word start, which beats a match inside a word, so
    // "war" finds a title about war before a surname that starts with it, and a
    // surname still finds its author (#2507).
    const esc = s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const L = 'a-z0-9\u00c0-\u024f';
    const whole = new RegExp('(^|[^' + L + '])' + esc + '($|[^' + L + '])');
    const start = new RegExp('(^|[^' + L + '])' + esc);
    const lc = (v) => String(v || '').toLowerCase();
    return authors.find((a) => eq(a.name)) || papers.find((p) => eq(p.title))
      || authors.find((a) => whole.test(lc(a.name))) || papers.find((p) => whole.test(lc(p.title)))
      || authors.find((a) => start.test(lc(a.name))) || papers.find((p) => start.test(lc(p.title)))
      || papers.find((p) => has(p.title)) || authors.find((a) => has(a.name))
      || null;
  }

  // Say what happened. A search that matches nothing, or matches a paper the
  // current filters are hiding, reads as a broken control otherwise: the map
  // simply does not move.
  function setFindMsg(text) {
    if (!findMsgEl) return;
    findMsgEl.textContent = text || '';
    findMsgEl.hidden = !text;
    if (findEl) {
      if (text) findEl.setAttribute('aria-invalid', 'true');
      else findEl.removeAttribute('aria-invalid');
    }
  }

  // Anyone who cannot see the map move gets told what happened (#1446). The
  // region is polite, so it waits its turn rather than cutting across.
  var announcedAt; // var, no initialiser: announce() can run during init, before this line
  function announce(text) {
    if (!liveEl) return;
    liveEl.textContent = text || '';
    announcedAt = Date.now();
  }

  // The card is a stack of divs, so its raw textContent runs each row into the
  // next ("...Frontline StatesChristopher David LaRoche · 2026Extended..."),
  // which is what a screen reader then reads out. Join the rows instead.
  function cardText() {
    return Array.prototype.map.call(card.children, (el) => el.textContent.trim())
      .filter(Boolean)
      .join(' · ');
  }

  function applyFind(q) {
    const node = resolveFind(q);
    spotlight = node;
    spotlightSet = null; // an explicit Find supersedes a pinned author
    // The Find message is a status region of its own, so the failure paths
    // announce through it and this one is cleared rather than left holding a
    // stale spotlight.
    if (!String(q || '').trim()) { setFindMsg(''); announce(''); }
    else if (!node) { setFindMsg(t('findNoMatch', 'No match in the corpus.')); announce(''); }
    else if (!nodeVisible(node)) { setFindMsg(t('findHidden', 'Found, but hidden by the current filters.')); announce(''); }
    else {
      setFindMsg('');
      announce(node.type === 'author'
        ? fill(node.paperCount === 1
          ? t('findSpotlightAuthorOne', 'Spotlighting {name}, 1 paper.')
          : t('findSpotlightAuthor', 'Spotlighting {name}, {count} papers.'),
          { name: node.name, count: node.paperCount })
        : fill(t('findSpotlightPaper', 'Spotlighting {title}.'), { title: node.title }));
    }
    if (node) {
      const wantLens = node.type === 'author' ? 'authors' : 'papers';
      if (lens !== wantLens) { switchLens(wantLens); return; } // switchLens syncs + draws
    }
    syncUrl();
    draw();
  }

  // Cross-lens jump (#1190): pin an author's papers on the Papers lens. The
  // author's name goes into the Find field so it is visible WHY the view
  // changed, and into the URL as author= so the state is shareable.
  // ── The corpus over time (#1192) ─────────────────────────────────────────
  // Position 0 is the whole corpus and 1..N are the annual conferences,
  // oldest first. The force layout never sees any of this: hidden nodes still
  // take part in tick(), so positions do not depend on the filter and one
  // year sits exactly where the next one will. That is what makes the frames
  // comparable, and it is the damping the issue asked for, by not needing any.
  function buildTimeControl() {
    if (!timeRangeEl) return;
    timeEditions = editions
      .filter((e) => /^\d{4}$/.test(e.key))
      .slice()
      .sort((a, b) => a.year - b.year);
    if (timeEditions.length < 2) { if (timeRowEl) timeRowEl.hidden = true; return; }
    timeRangeEl.max = String(timeEditions.length);
    timeRangeEl.addEventListener('input', () => {
      stopPlay();
      setTimeIndex(Number(timeRangeEl.value), true);
    });
    if (timePlayEl) timePlayEl.addEventListener('click', () => (playTimer ? stopPlay() : startPlay()));
    syncTimeControl();
  }

  function setTimeIndex(i, announceIt) {
    if (i <= 0) editions.forEach((e) => activeEditions.add(e.key));
    else {
      activeEditions.clear();
      activeEditions.add(timeEditions[i - 1].key);
    }
    syncEditionChips();
    syncUrl();
    draw();
    if (announceIt) announce(timeLabelEl ? timeLabelEl.textContent : '');
  }

  // The slider follows the chips as well as driving them, so a filter built by
  // hand does not leave it telling a different story. Where the chips say
  // something the slider cannot express, the label says that instead.
  function syncTimeControl() {
    if (!timeRangeEl || !timeEditions.length) return;
    const all = activeEditions.size === editions.length;
    const only = activeEditions.size === 1 ? [...activeEditions][0] : null;
    const idx = only ? timeEditions.findIndex((e) => e.key === only) : -1;
    if (all) {
      timeRangeEl.value = '0';
      timeLabelEl.textContent = t('timeEvery', 'Every edition');
    } else if (idx !== -1) {
      timeRangeEl.value = String(idx + 1);
      timeLabelEl.textContent = timeEditions[idx].label;
    } else {
      timeLabelEl.textContent = fill(t('timeSomeEditions', '{count} editions'), { count: activeEditions.size });
    }
    timeRangeEl.setAttribute('aria-valuetext', timeLabelEl.textContent);
  }

  function startPlay() {
    if (!timeEditions.length) return;
    let i = Number(timeRangeEl.value) || 0;
    if (i >= timeEditions.length) i = 0;
    timePlayEl.dataset.playing = 'true';
    timePlayEl.setAttribute('aria-label', t('timePause', 'Pause'));
    timePlayEl.title = t('timePause', 'Pause');
    const step = () => {
      i += 1;
      timeRangeEl.value = String(i);
      setTimeIndex(i, false);
      if (i >= timeEditions.length) stopPlay();
    };
    step();
    playTimer = setInterval(step, STEP_MS);
  }

  function stopPlay() {
    if (playTimer) clearInterval(playTimer);
    playTimer = null;
    if (timePlayEl) {
      delete timePlayEl.dataset.playing;
      timePlayEl.setAttribute('aria-label', t('timePlay', 'Play through the editions'));
      timePlayEl.title = t('timePlay', 'Play through the editions');
    }
  }

  // ── Theme hub panel (#1465) ──────────────────────────────────────────────
  // Which themes does this one actually bridge into? The map draws a paper
  // between the hubs it touches, so the bridges are visible as geometry and
  // nowhere stated. Counted across the whole lens rather than the filtered
  // view, to match the corpus-wide figures beside them.
  function hubBridges(hub) {
    const tally = new Map();
    items().forEach((n) => {
      if (n.hubs.indexOf(hub.id) === -1) return;
      n.hubs.forEach((id) => {
        if (id === hub.id) return;
        tally.set(id, (tally.get(id) || 0) + 1);
      });
    });
    return [...tally.entries()]
      .sort((a, b) => b[1] - a[1])
      .slice(0, 3)
      .map(([id, n]) => ({ hub: hubById[id], n: n }))
      .filter((x) => x.hub);
  }

  function isSolo(hub) {
    return activeHubs.size === 1 && activeHubs.has(hub.id);
  }

  // `opts.boot`: opened by the page itself (a theme page, a ?theme= link),
  // not by a tap, so it must not scroll the page away from the map (#2506).
  function openHubPanel(hub, opts) {
    if (!hubPanelEl) return;
    bridge = null;
    pinnedHub = hub;
    hovered = null; showCard(null); unpin();

    const facts = themeFacts[hub.name];
    const inLens = items().filter((n) => n.hubs.indexOf(hub.id) !== -1);
    const shown = inLens.filter(nodeVisible).length;
    const noun = lens === 'authors' ? t('authors', 'authors') : t('papers', 'papers');

    hubNameEl.textContent = hubLabel(hub);
    // On a theme page its own panel would repeat the lede's figures and the
    // feed and identifier links at the foot, and link to the page itself.
    const ownPage = !!pageThemeName && hub.name === pageThemeName;
    hubMetaEl.hidden = ownPage;

    // Corpus figures where the build has them, the map's own count otherwise
    // (the Untagged hub is not a research theme and has no page behind it).
    const bits = [];
    if (facts && lens === 'papers') {
      bits.push(facts.count + ' ' + (facts.count === 1 ? t('paper', 'paper') : t('papers', 'papers')));
      // Built here rather than read from facts.yearRange, which is English
      // ("2017 to 2026") because it is composed in the data layer (#1495).
      if (facts.firstYear && facts.lastYear) {
        bits.push(facts.firstYear === facts.lastYear
          ? String(facts.firstYear)
          : facts.firstYear + ' ' + t('yearRangeJoiner', 'to') + ' ' + facts.lastYear);
      }
      if (facts.authorCount) {
        bits.push(facts.authorCount + ' '
          + (facts.authorCount === 1 ? t('author', 'author') : t('authors', 'authors')));
      }
    } else {
      bits.push(inLens.length + ' '
        + (inLens.length === 1
          ? (lens === 'authors' ? t('author', 'author') : t('paper', 'paper'))
          : noun));
    }
    hubMetaEl.textContent = bits.join(' · ')
      + (shown !== inLens.length
        ? fill(t('hubShownUnderFilters', ' · {count} shown under the current filters'), { count: shown })
        : '');

    const hadFocus = hubPanelEl.contains(document.activeElement);
    hubBridgesEl.replaceChildren();
    const bridges = hubBridges(hub);
    if (bridges.length) {
      const lead = document.createElement('span');
      lead.className = 'atlas-hub__lead';
      lead.textContent = fill(t('hubShares', 'Shares {noun} with'), { noun: noun });
      hubBridgesEl.append(lead);
      bridges.forEach((b) => {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'atlas-chip';
        btn.style.setProperty('--chip-dot', hubFill(b.hub));
        btn.textContent = hubLabel(b.hub) + ' (' + b.n + ')';
        // The count is the promise: pressing it shows those papers rather
        // than moving the panel to the other theme (#1468).
        btn.addEventListener('click', () => openBridge(hub, b.hub));
        hubBridgesEl.append(btn);
      });
    }

    // The Untagged hub is a bucket of papers waiting for a theme, so it does
    // not get called one.
    const soloLabel = hub.type === 'untagged'
      ? t('hubShowOnlyPapers', 'Show only these papers')
      : t('hubShowOnlyTheme', 'Show only this theme');
    hubFilterEl.textContent = isSolo(hub) ? t('hubShowEveryTheme', 'Show every theme again') : soloLabel;
    hubFilterEl.onclick = () => {
      if (isSolo(hub)) hubs.forEach((h) => activeHubs.add(h.id));
      else { activeHubs.clear(); activeHubs.add(hub.id); }
      syncThemeChips();
      hubFilterEl.textContent = isSolo(hub) ? t('hubShowEveryTheme', 'Show every theme again') : soloLabel;
      announce(isSolo(hub)
        ? fill(t('liveOnly', 'The map now shows only {name}.'), { name: hubNameEl.textContent })
        : t('liveEvery', 'The map shows every theme again.'));
      syncUrl();
      draw();
    };

    // Built per theme, not templated with a placeholder href. The Untagged hub
    // is a bucket rather than a theme, so it has neither a page nor a feed and
    // simply gets no links.
    hubActionsEl.querySelectorAll('.atlas-hub__link').forEach((a) => a.remove());
    // The slug arrives through the DOM, in the JSON the page embeds, and it
    // ends up in an href. It is our own build data rather than anything a
    // reader controls, but a value read out of the document and put into a
    // link is a scheme injection in the general case, and the build's own
    // rule (atlasThemePages.js) already guarantees the shape. Assert it here
    // and the URL can only ever be a same-origin path.
    const slug = facts && facts.slug;
    if (!ownPage && slug && /^[a-z0-9-]+$/.test(slug)) {
      [[t('hubOpenPage', 'Open its Atlas page'), '/anthology-atlas/theme/' + slug + themeSuffix + '.html'],
       [t('hubFollow', 'Follow this theme'), '/feeds/themes/' + slug + '.xml']].forEach(([text, href]) => {
        const a = document.createElement('a');
        a.className = 'atlas-hub__link';
        a.href = href;
        a.textContent = text;
        hubActionsEl.append(a);
      });
    }
    // The theme's concept URI in the published vocabulary (#1249 / #1571).
    // Linked by PATH rather than by the absolute URI the vocabulary prints:
    // same-origin either way, and the key gets the same shape assertion the
    // slug above does, so nothing read out of the document can become a
    // scheme. The key is stable and locale-agnostic, unlike the slug.
    const key = facts && facts.key;
    if (!ownPage && key && /^[a-z0-9-]+$/.test(key)) {
      const a = document.createElement('a');
      a.className = 'atlas-hub__link';
      a.href = '/vocab/themes/' + key + '/';
      a.textContent = t('vocabConcept', 'Permanent identifier');
      hubActionsEl.append(a);
    }

    hubPanelEl.hidden = false;
    announce(hubNameEl.textContent + '. ' + hubMetaEl.textContent);
    syncUrl();   // the open panel is part of the view now (#1473)
    draw();
    // On a phone the panel opens below the map, out of sight of the tap that
    // opened it.
    keepPanelFocus(hadFocus);
    if (coarse && !(opts && opts.boot) && hubPanelEl.scrollIntoView) {
      hubPanelEl.scrollIntoView({ block: 'nearest', behavior: reduceMotion ? 'auto' : 'smooth' });
    }
  }

  // The intersection of two themes: the papers that carry both, or the authors
  // who have worked in both (#1468). The count on a bridge chip was the one
  // number on the page you could not get to the papers behind.
  function openBridge(a, b, opts) {
    if (!hubPanelEl) return;
    bridge = { a: a, b: b };
    pinnedHub = null;
    hovered = null; showCard(null); unpin();

    const both = items().filter((n) => n.hubs.indexOf(a.id) !== -1 && n.hubs.indexOf(b.id) !== -1);
    const label = hubLabel;
    // One sentence per case rather than a noun glued onto a count: the verb
    // agrees with the number in English and inflects differently again in
    // French and German, so the whole sentence is the translatable unit.
    const key = lens === 'authors'
      ? (both.length === 1 ? 'hubBothAuthorOne' : 'hubBothAuthors')
      : (both.length === 1 ? 'hubBothPaperOne' : 'hubBothPapers');
    const fallbacks = {
      hubBothAuthorOne: '1 author has worked in both. The map and the list below show them.',
      hubBothAuthors: '{count} authors have worked in both. The map and the list below show them.',
      hubBothPaperOne: '1 paper carries both themes. The map and the list below show it.',
      hubBothPapers: '{count} papers carry both themes. The map and the list below show them.',
    };

    hubNameEl.textContent = label(a) + ' / ' + label(b);
    hubMetaEl.hidden = false;
    hubMetaEl.textContent = fill(t(key, fallbacks[key]), { count: both.length });

    // Each side stays one press away, so a bridge is a place to look from
    // rather than a dead end.
    const hadFocus = hubPanelEl.contains(document.activeElement);
    hubBridgesEl.replaceChildren();
    const lead = document.createElement('span');
    lead.className = 'atlas-hub__lead';
    lead.textContent = t('hubLookAt', 'Look at');
    hubBridgesEl.append(lead);
    [a, b].forEach((h) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'atlas-chip';
      btn.style.setProperty('--chip-dot', hubFill(h));
      btn.textContent = fill(t('hubOnItsOwn', '{name} on its own'), { name: label(h) });
      btn.addEventListener('click', () => { bridge = null; openHubPanel(h); syncUrl(); });
      hubBridgesEl.append(btn);
    });

    hubActionsEl.querySelectorAll('.atlas-hub__link').forEach((el) => el.remove());
    hubFilterEl.textContent = t('hubShowEveryPaper', 'Show every paper again');
    hubFilterEl.onclick = () => { closeHubPanel(); };

    hubPanelEl.hidden = false;
    announce(hubNameEl.textContent + '. ' + hubMetaEl.textContent);
    syncUrl();
    draw();
    keepPanelFocus(hadFocus);
    if (coarse && !(opts && opts.boot) && hubPanelEl.scrollIntoView) {
      hubPanelEl.scrollIntoView({ block: 'nearest', behavior: reduceMotion ? 'auto' : 'smooth' });
    }
  }

  // Pressing a chip in the panel rebuilds the chips, and the pressed button
  // went with them, dropping keyboard focus to the top of the page (#2507).
  // Focus moves to the panel's heading, which now names what is shown.
  function keepPanelFocus(hadFocus) {
    if (hadFocus && !hubPanelEl.contains(document.activeElement)) hubNameEl.focus({ preventScroll: true });
  }

  function closeHubPanel() {
    if (!pinnedHub && !bridge) return;
    pinnedHub = null;
    bridge = null;
    const hadFocus = hubPanelEl && hubPanelEl.contains(document.activeElement);
    if (hubPanelEl) hubPanelEl.hidden = true;
    // Hiding the panel would strand focus on a hidden button.
    if (hadFocus) canvas.focus({ preventScroll: true });
    // A bridge narrows what the map shows and an open panel is in the URL, so
    // closing either has to be written down rather than left behind.
    syncUrl();
    draw();
  }

  function showAuthorPapers(node) {
    const ids = new Set(node.paperIdx.map((i) => papers[i] && papers[i].id).filter(Boolean));
    if (!ids.size) return;
    spotlight = null;
    spotlightSet = { ids, label: node.name };
    if (findEl) findEl.value = node.name;
    hovered = null; showCard(null);
    if (lens !== 'papers') switchLens('papers'); else { syncUrl(); draw(); }
  }

  function buildAuthorOpts() {
    authorOptsEl.appendChild(chip(t('optCollab', 'Collaborators only'), collabOnly, (b) => {
      collabOnly = !collabOnly;
      b.setAttribute('aria-pressed', collabOnly ? 'true' : 'false');
      syncUrl();
      draw();
    }));
  }

  // Coverage overlay (#1152): dim papers without an abstract on file, so the
  // recovery work's remaining gaps show WHERE they sit — which themes and
  // editions are still dark — not just when (the per-year bars on /anthology).
  function buildPaperOpts() {
    if (!paperOptsEl) return;
    paperOptsEl.appendChild(chip(t('optAbstracts', 'Abstract on file'), abstractsOnly, (b) => {
      abstractsOnly = !abstractsOnly;
      b.setAttribute('aria-pressed', abstractsOnly ? 'true' : 'false');
      syncUrl();
      draw();
    }));
    // Paper-to-paper adjacency (#1188), off by default: 890 edges is a lot of
    // ink, and the hub anchoring is the primary reading of this lens.
    paperOptsEl.appendChild(chip(t('optLinks', 'Link related papers'), paperEdgesOn, (b) => {
      paperEdgesOn = !paperEdgesOn;
      b.setAttribute('aria-pressed', paperEdgesOn ? 'true' : 'false');
      syncUrl();
      draw();
    }));
  }

  // Connected components over the co-author edges (size ≥ 2) — the headline
  // "clusters" figure, derived, never hardcoded. #1129.
  function clusterCount() {
    const parent = new Map();
    const find = (x) => { while (parent.get(x) !== x) { parent.set(x, parent.get(parent.get(x))); x = parent.get(x); } return x; };
    const touched = new Set();
    coEdges.forEach((e) => {
      [e.a.id, e.b.id].forEach((id) => { if (!parent.has(id)) parent.set(id, id); touched.add(id); });
      const ra = find(e.a.id), rb = find(e.b.id);
      if (ra !== rb) parent.set(ra, rb);
    });
    const roots = new Set([...touched].map(find));
    return roots.size;
  }

  // The strongest pair of themes in the corpus, by shared papers. Also what
  // the first finding points at (#1468).
  function busiestBridge() {
    const tally = new Map();
    papers.forEach((p) => {
      const ids = p.hubs.filter((id) => hubById[id] && hubById[id].type === 'theme');
      for (let i = 0; i < ids.length; i++) {
        for (let j = i + 1; j < ids.length; j++) {
          const key = ids[i] < ids[j] ? ids[i] + '|' + ids[j] : ids[j] + '|' + ids[i];
          tally.set(key, (tally.get(key) || 0) + 1);
        }
      }
    });
    let best = null;
    tally.forEach((n, key) => {
      if (!best || n > best.n) {
        const [x, y] = key.split('|');
        best = { a: hubById[x], b: hubById[y], n: n };
      }
    });
    return best && best.a && best.b ? best : null;
  }

  // The edition that spread across the most themes, which is a different
  // question from the edition with the most papers.
  function broadestEdition() {
    let best = null;
    editions.forEach((e) => {
      const spread = new Set();
      papers.forEach((p) => {
        if (p.edition !== e.key) return;
        p.hubs.forEach((id) => { if (hubById[id] && hubById[id].type === 'theme') spread.add(id); });
      });
      if (!best || spread.size > best.n) best = { edition: e, n: spread.size };
    });
    return best;
  }

  // Findings rather than inventory (#1468). The tiles beside these count the
  // corpus, which a reader could get from the Anthology. These say something
  // only the map's own structure knows, and the first one is a way in.
  function buildFindings() {
    if (!findingsEl) return;
    findingsEl.replaceChildren();
    if (lens !== 'papers') return;

    const add = (text, onClick) => {
      const el = document.createElement(onClick ? 'button' : 'span');
      el.className = 'atlas-finding' + (onClick ? ' is-action' : '');
      if (onClick) { el.type = 'button'; el.addEventListener('click', onClick); }
      el.textContent = text;
      findingsEl.append(el);
    };

    const bb = busiestBridge();
    if (bb) {
      // Theme names carry their own "and" ("Arms acquisition and transfer"),
      // so a sentence joining two of them with another one is unreadable.
      add(fill(t('findingBridge', 'Busiest bridge: {count} papers in both {a} / {b}'),
        { count: bb.n, a: hubLabel(bb.a), b: hubLabel(bb.b) }), () => openBridge(bb.a, bb.b));
    }
    const be = broadestEdition();
    if (be && be.edition) {
      add(fill(t('findingSpanned', '{edition} spanned {count} of the {total} research themes'),
        { edition: be.edition.label, count: be.n, total: hubs.filter((h) => h.type === 'theme').length }));
    }
    const multi = papers.filter((p) => p.hubs.filter((id) => hubById[id] && hubById[id].type === 'theme').length > 1).length;
    if (multi) {
      add(fill(t('findingMulti', '{pct}% of papers sit in more than one theme'),
        { pct: Math.round((multi / papers.length) * 100) }));
    }
  }

  function buildStats() {
    statsEl.replaceChildren();
    buildFindings();
    // The Papers-lens figures repeat the lede and the Anthology header, so the
    // tiles show in the Authors lens only. The tour skips a hidden target.
    statsEl.hidden = lens !== 'authors';
    let rows;
    if (lens === 'authors') {
      const collaborating = authors.filter((a) => a.coCount).length;
      rows = [
        ['' + authors.length, t('statAuthors', 'authors')],
        ['' + collaborating, t('statWithCoauthor', 'with a co-author')],
        ['' + coEdges.length, t('statPairs', 'co-author pairs')],
        ['' + clusterCount(), t('statClusters', 'collaboration clusters')],
      ];
    } else {
      const withPage = papers.filter((p) => p.hasPage).length;
      rows = [
        ['' + papers.length, t('statPapers', 'papers')],
        ['' + editions.length, fill(t('statEditions', 'editions, {from}–{to}'),
          { from: yearsAsc[0], to: yearsAsc[yearsAsc.length - 1] })],
        ['' + hubs.filter((h) => h.type === 'theme').length, t('statThemes', 'research themes')],
        [withPage + ' / ' + papers.length, t('statWithPage', 'with an Anthology page')],
      ];
    }
    rows.forEach(([b, s]) => {
      const el = document.createElement('div');
      el.className = 'atlas-stat';
      const bb = document.createElement('span'); bb.className = 'atlas-stat-value'; bb.textContent = b;
      const ss = document.createElement('span'); ss.textContent = s;
      el.append(bb, ss);
      statsEl.appendChild(el);
    });
  }

  function switchLens(next) {
    if (next === lens) return;
    // A hub holds different members in each lens, so its panel is stale the
    // moment the lens changes.
    closeHubPanel();
    lens = next;
    syncUrl();
    hovered = null; showCard(null);
    lensEl.querySelectorAll('button').forEach((b) =>
      b.setAttribute('aria-pressed', b.dataset.lens === lens ? 'true' : 'false'));
    const authorMode = lens === 'authors';
    if (authorOptsEl) authorOptsEl.hidden = !authorMode;
    if (paperOptsEl) paperOptsEl.hidden = authorMode;
    if (legendPapers) legendPapers.hidden = authorMode;
    if (legendAuthors) legendAuthors.hidden = !authorMode;
    recountHubs();
    buildStats();
    seedPositions();
    reheat(320);
  }

  // ── Boot ──
  fetch('/data/anthology-atlas.json', { cache: 'no-cache' })
    .then((r) => { if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); })
    .then((data) => {
      readTheme();

      // Hubs: one per theme (canonical order), plus UNTAGGED if any paper or
      // author has no theme. wheel index keys the colour, kept off the theme's
      // position so the palette is stable as themes are added.
      const themeName = new Set(data.themes);
      data.themes.forEach((name, i) => {
        const h = { id: 't' + i, type: 'theme', name, wheel: i, count: 0, members: [] };
        hubs.push(h); hubById[h.id] = h;
      });
      const untaggedHub = { id: 'untagged', type: 'untagged', name: 'Untagged', wheel: 0, count: 0, members: [] };
      const idOfTheme = {};
      hubs.forEach((h) => { if (h.type === 'theme') idOfTheme[h.name] = h.id; });

      let needUntagged = false;
      const hubIdsFor = (themeList) => {
        const ids = (themeList || []).filter((t) => themeName.has(t)).map((t) => idOfTheme[t]);
        if (!ids.length) { ids.push('untagged'); needUntagged = true; }
        return ids;
      };

      papers = data.papers.map((p, i) => ({
        id: 'p' + i, type: 'paper',
        title: p.title, authors: p.authors || [], year: p.year, panel: p.panel,
        edition: p.edition, url: p.url, hasPage: !!p.hasPage, hasAbstract: !!p.hasAbstract,
        published: !!p.published, prize: !!p.prize, upcoming: !!p.upcoming,
        hubs: hubIdsFor(p.themes), r: p.hasPage ? 4.6 : 3.6, x: 0, y: 0, vx: 0, vy: 0,
      }));

      authors = (data.authors || []).map((a, i) => ({
        id: 'a' + i, type: 'author',
        name: a.name, url: a.url, years: a.years || [], editions: a.editions || [],
        paperIdx: a.paperIdx || [],
        paperCount: a.paperCount || 0,
        hubs: hubIdsFor(a.themes),
        // Dot radius scales with paper count, capped at 7 (floor 3 keeps the
        // hover/click target usable for one-paper authors). #1129.
        r: Math.max(3, Math.min(7, 2 + Math.sqrt(a.paperCount || 1) * 1.5)),
        coCount: 0, coPeers: [], coPeerNodes: [], x: 0, y: 0, vx: 0, vy: 0,
      }));
      if (needUntagged) { hubs.push(untaggedHub); hubById.untagged = untaggedHub; }

      // Co-author edges: resolve index pairs to author node refs, and record
      // each author's co-peers for the hover card + collaborators-only filter.
      coEdges = (data.coauthorEdges || [])
        .map((e) => ({ a: authors[e.a], b: authors[e.b], weight: e.weight }))
        .filter((e) => e.a && e.b);
      coEdges.forEach((e) => {
        e.a.coPeers.push(e.b.id); e.a.coPeerNodes.push(e.b); e.a.coCount++;
        e.b.coPeers.push(e.a.id); e.b.coPeerNodes.push(e.a); e.b.coCount++;
      });

      // Paper-to-paper edges (#1188): resolve index pairs to paper node refs.
      paperEdges = (data.paperEdges || [])
        .map((e) => ({ a: papers[e.a], b: papers[e.b], weight: e.weight }))
        .filter((e) => e.a && e.b);

      yearsAsc = data.years.slice().sort((a, b) => a - b);
      editions = data.editions || [];
      upcoming = data.upcoming || null;

      editions.forEach((e) => activeEditions.add(e.key));
      hubs.forEach((h) => activeHubs.add(h.id));
      // Deep link (#1151): restore lens/years/themes/collab from the URL
      // before the chips render, so their pressed state matches.
      const urlLens = applyUrlState();

      recountHubs();
      buildStats();
      buildEditionChips();
      buildThemeChips();
      buildTimeControl();
      bulkRefreshers.push(buildBulk(
        yearsBulkEl,
        (on) => setAllChips(yearsEl, activeEditions, editions.map((e) => e.key), on),
        () => activeEditions.size === editions.length,
        () => activeEditions.size === 0));
      bulkRefreshers.push(buildBulk(
        themesBulkEl,
        (on) => setAllChips(themesEl, activeHubs, hubs.map((h) => h.id), on),
        () => activeHubs.size === hubs.length,
        () => activeHubs.size === 0));
      if (filtersClearEl) {
        filtersClearEl.addEventListener('click', (e) => {
          // The button lives inside the <summary>, so its click would
          // otherwise toggle the disclosure on the way up.
          e.preventDefault();
          e.stopPropagation();
          setAllChips(yearsEl, activeEditions, editions.map((x) => x.key), true);
          setAllChips(themesEl, activeHubs, hubs.map((h) => h.id), true);
          announce(t('liveCleared', 'Filters cleared. The whole corpus is on the map.'));
        });
      }
      buildLensChips();
      buildAuthorOpts();
      buildPaperOpts();

      // Collapse the filter rows on load, at every width (#1430). Phones got
      // this in #1191; a 1280x900 desktop had the same problem, with 12
      // edition chips and 18 theme chips putting the top of the map at
      // y=1074 on a first visit. The summary carries the active-filter count,
      // and the no-JS case keeps the markup's `open`.
      if (filtersEl) filtersEl.open = false;
      updateFilterSummary();

      resize();
      seedPositions();
      seededW = W;
      updateZoomUi();
      reheat(320);
      if (urlLens) switchLens(urlLens);
      if (pendingBridge) {
        openBridge(pendingBridge.a, pendingBridge.b, { boot: true });
        pendingBridge = null;
      } else if (pendingHub) {
        openHubPanel(pendingHub, { boot: true });
        pendingHub = null;
      }

      // Find control (#1154): options, events, and the find= deep link.
      buildFindOptions();
      if (findEl) {
        // Enter fires keydown and then change, and both ran the search, so the
        // result was announced twice (#2507).
        let foundFor = null;
        findEl.addEventListener('change', () => { if (findEl.value !== foundFor) applyFind(findEl.value); foundFor = null; });
        findEl.addEventListener('keydown', (e) => { if (e.key === 'Enter') { foundFor = findEl.value; applyFind(findEl.value); } });
        findEl.addEventListener('input', () => {
          setFindMsg('');
          if (!findEl.value.trim() && (spotlight || spotlightSet)) {
            spotlight = null; spotlightSet = null; syncUrl(); draw();
          }
        });
        const sp = new URL(location.href).searchParams;
        const urlAuthor = sp.get('author');
        const urlFind = sp.get('find');
        if (urlAuthor) {
          const a = authors.find((x) => x.name === urlAuthor)
            || authors.find((x) => x.name.toLowerCase() === urlAuthor.toLowerCase());
          if (a) showAuthorPapers(a);
        } else if (urlFind) { findEl.value = urlFind; applyFind(urlFind); }
      }
    })
    .catch((e) => {
      console.error(e);
      // The corpus figures moved below the map in #1430, so a failure message
      // dropped in there would sit under an empty stage, off the fold. It
      // belongs where the map should have been.
      loadFailed = true;
      statsEl.textContent = '';
      readTheme();  // the success path reads the tokens; this path never got there
      resize();
      draw();
    });

  // A phone's address bar showing or hiding fires resize on every scroll, and
  // each one re-seeded the layout and set the map moving again (#2507). The
  // canvas is redrawn at its new size at once, and the layout only re-seeds
  // when the width settles on a new value.
  function onResize() {
    if (seededW < 0) return;  // the data has not arrived yet
    resize(); clampView(); draw();
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(() => {
      if (Math.abs(W - seededW) < 2) return;
      seededW = W; seedPositions(); clampView(); reheat(140);
    }, 150);
  }
  if ('ResizeObserver' in window) new ResizeObserver(onResize).observe(canvas);
  else window.addEventListener('resize', onResize);

  // Re-read colours on a theme flip and repaint. Year colours depend on
  // light/dark, so rebuild the ramp too. Theme hub colours are fixed hexes,
  // so only the ink/chrome tokens change.
  function repaintTheme() { readTheme(); draw(); }
  // The manual toggle stamps data-theme on the root.
  new MutationObserver(repaintTheme)
    .observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
  // A reader who has never touched the toggle is on the OS setting, which
  // isDark() falls back to, and nothing was watching it (#1649). Flipping
  // macOS or Windows to dark mid-visit repainted the page around a canvas
  // that kept the light palette, which reads as broken rather than as a
  // preference not yet applied.
  if (window.matchMedia) {
    const osTheme = window.matchMedia('(prefers-color-scheme: dark)');
    const onOsTheme = () => {
      // The manual toggle wins while it is set, so an OS flip under it is not
      // ours to act on.
      if (!document.documentElement.hasAttribute('data-theme')) repaintTheme();
    };
    if (osTheme.addEventListener) osTheme.addEventListener('change', onOsTheme);
    else if (osTheme.addListener) osTheme.addListener(onOsTheme);
  }

  // ── Welcome strip + guided tour (#1134) ──────────────────────────────────
  // First-visit welcome strip + a coachmark tour, both keyed on the same
  // localStorage flag. The engine is the reusable window.eissTour (atlas-
  // tour.js, loaded with defer before this script); we build the step list
  // lazily at click time — viewport-aware, and filtering steps whose target
  // is hidden so "Step X of N" stays honest. Ported from the NetSec directory
  // pattern (people-directory.js). The Atlas is EN-only (#1124), so the step
  // copy is English inline rather than routed through i18n.
  const TOUR_KEY = 'eiss-atlas-tour-seen';

  function markSeen() {
    try { localStorage.setItem(TOUR_KEY, 'true'); } catch (e) {}
    if (welcomeEl) welcomeEl.hidden = true;
    // Drop the pre-paint reveal class, or the CSS override would keep the
    // dismissed strip visible despite the hidden attribute.
    document.documentElement.classList.remove('atlas-welcome');
  }

  function startTour() {
    if (!window.eissTour) return; // engine missing — fail gracefully
    if (welcomeEl) welcomeEl.hidden = true;
    // The filter rows start collapsed now (#1430), and a step whose target is
    // inside a closed <details> measures zero and gets dropped below, which
    // would quietly cost the tour its editions and themes steps. The tour is
    // the one moment the filters are the subject, so open them for it.
    if (filtersEl) filtersEl.open = true;
    const keyEl = document.getElementById('atlas-key');
    if (keyEl) keyEl.open = true;
    // Viewport-aware split (NetSec's isPhone pattern): phones get a shorter
    // walkthrough that skips the lens-switching Authors step, whose control
    // row wraps off-screen at 375px.
    const isPhone = window.matchMedia && window.matchMedia('(max-width: 640px)').matches;
    const lensStep = { target: '#atlas-lens',
      title: t('tourLensTitle', 'Two lenses over one archive'),
      body: t('tourLensBody', 'Switch between Papers, one dot per paper, coloured by its research theme, and Authors, one dot per person, with co-authorship drawn on top.') };
    const themesStep = { target: '#atlas-themes',
      title: t('tourThemesTitle', 'Spotlight a research theme'),
      body: t('tourThemesBody', 'Each labelled hub is one research theme. Toggle a chip to fade the rest; drag a hub on the map to pull its cluster apart.') };
    const stageStep = { target: '.atlas-stage',
      title: t('tourStageTitle', 'Read the map'),
      body: t('tourStageBody', 'Solid dots have an Anthology page; hollow rings are programme entries without one yet. Point at or tap any dot for details, then follow it through to the Anthology.') };
    // The figures row shows in the Authors lens only, so the step asks for
    // that lens (#2502). It was filtered out as hidden and never shown.
    const statsStep = { target: '#atlas-stats', lens: 'authors',
      title: t('tourStatsTitle', 'The corpus at a glance'),
      body: t('tourStatsBody', 'These figures are generated from the same data as the Anthology, so they update as the archive grows.') };
    const editionsStep = { target: '#atlas-years',
      title: t('tourEditionsTitle', 'Filter by edition'),
      body: t('tourEditionsBody', 'Toggle editions on and off to narrow the map — the annual conferences by year, and the joint events on their own chips. All and None do a whole row at once.') };
    const desktopSteps = [
      lensStep,
      editionsStep,
      themesStep,
      stageStep,
      { target: '#atlas-legend',
        title: t('tourLegendTitle', 'What the markers mean'),
        body: t('tourLegendBody', 'The legend decodes the dot styles: a landing page vs a programme-only entry, a Best Paper Prize ring, and a published version on record.') },
      { target: '#atlas-authoropts', lens: 'authors',
        title: t('tourCollabTitle', 'Collaboration, up close'),
        body: t('tourCollabBody', '‘Collaborators only’ hides solo authors so the co-authorship clusters stand out. We’ve switched you to the Authors lens to show it.') },
      statsStep,
    ];
    // The welcome strip used to teach the editions filter in its tip list, and
    // that list went in #1444, so the phone tour picks the step up rather than
    // letting the lesson fall between the two.
    // No stats step on a phone: it needs the Authors lens, which the phone
    // tour does not switch to.
    const mobileSteps = [lensStep, editionsStep, themesStep, stageStep];
    const rawSteps = isPhone ? mobileSteps : desktopSteps;
    // Drop steps whose target is absent/hidden/zero-size. A lens:'authors'
    // step is kept (onStep un-hides its row) as long as there are authors.
    const tourSteps = rawSteps.filter(function (s) {
      if (s.lens === 'authors') return authors.length > 0 && !!authorOptsEl;
      const el = document.querySelector(s.target);
      if (!el || el.hidden) return false;
      const r = el.getBoundingClientRect();
      return r.width > 0 || r.height > 0;
    });
    window.eissTour({
      steps: tourSteps.length ? tourSteps : rawSteps,
      labels: {
        next: t('tourNext', 'Next'), prev: t('tourPrev', 'Back'), done: t('tourDone', 'Done'), skip: t('tourSkip', 'Skip'),
        stepOf: t('tourStepOf', 'Step %1 of %2'), closeLabel: t('tourClose', 'Close tour'),
      },
      // Put the atlas in the lens each step describes, so back/forward keep the
      // right view and the Authors step's control row is visible.
      onStep: function (step) { switchLens(step.lens === 'authors' ? 'authors' : 'papers'); },
      onComplete: function () { markSeen(); switchLens('papers'); },
    }).start();
  }

  // Auto-show the strip on first visit. The inline head script already made it
  // visible pre-paint via html.atlas-welcome (so it never pops in and shifts
  // the layout); here we reconcile the real hidden attribute and retire the
  // bridging class.
  if (welcomeEl && welcomeDismiss) {
    let seen = false;
    try { seen = localStorage.getItem(TOUR_KEY) === 'true'; } catch (e) {}
    if (!seen) welcomeEl.hidden = false;
    document.documentElement.classList.remove('atlas-welcome');
    welcomeDismiss.addEventListener('click', markSeen);
    if (welcomeTour) welcomeTour.addEventListener('click', startTour);
  }
  // The `?` button re-opens the tour any time, even after dismissal.
  if (tourTrigger) tourTrigger.addEventListener('click', startTour);
})();
