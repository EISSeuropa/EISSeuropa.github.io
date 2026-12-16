// Site search, powered by Pagefind.
//
// The search index (/pagefind/pagefind.js + wasm shards) is generated at
// deploy time by `pagefind --site _site`, so it only exists on the
// published site. On local dev the import fails and the modal shows the
// "unavailable" notice rather than throwing. The header trigger and the
// keyboard shortcut (Cmd/Ctrl-K) still opens the modal locally so the
// chrome can be checked, they just can't return results without the index.
//
// Accessibility: the dialog is a real modal (background set `inert` while
// open, Tab trapped among the dialog's visible controls: the input, the
// theme link, the type chips and the close button) and the input
// is a WAI-ARIA combobox driving the results listbox via
// aria-activedescendant — Arrow/Home/End move a virtual selection, Enter
// follows the active result, and the options carry no nested focusable
// elements (the row itself is the option).
//
// Locale-aware UI strings ride on data-* attributes the layout writes from
// the i18n catalog (see the data block injected in base.njk).
(() => {
  const overlay = document.querySelector("[data-search-overlay]");
  if (!overlay) return;

  const dialog = overlay.querySelector("[data-search-dialog]");
  const input = overlay.querySelector("[data-search-input]");
  const resultsEl = overlay.querySelector("[data-search-results]");
  const statusEl = overlay.querySelector("[data-search-status]");
  const closeBtn = overlay.querySelector("[data-search-close]");
  const triggers = document.querySelectorAll("[data-search-trigger]");

  // Strings handed over by the layout (the whole `search` block of i18n.js).
  // Fall back to plain English so a missing data-attribute never renders an
  // empty string.
  const stringsEl = document.querySelector("[data-search-strings]");
  const lang = (stringsEl && stringsEl.getAttribute("data-search-lang")) || document.documentElement.lang || "en";
  const strings = (() => {
    let parsed = {};
    if (stringsEl) {
      try { parsed = JSON.parse(stringsEl.getAttribute("data-search-strings")); } catch (_) {}
    }
    return Object.assign({
      noResults: "No results found.",
      unavailable: "Search is available on the published site.",
      failed: "Search failed. Please try again.",
      searching: "Searching…",
      results: "Results: {n}",
      partial: "No page on this site has all of these words. Showing pages with: {words}.",
      fromSister: "From netsec-cost.eu",
      themeLink: "Papers on {theme} in the Anthology Atlas",
      filters: { all: "All", paper: "Papers", person: "People", conference: "Conferences", news: "News and Belvedere", page: "Other pages" },
    }, parsed);
  })();

  const themeEl = overlay.querySelector("[data-search-theme]");
  const filtersEl = overlay.querySelector("[data-search-filters]");
  // The sister site (#2480). Its index is searched as a Pagefind instance
  // of its own, so its results never crowd out this site's and a failure
  // there only empties its group.
  const sister = overlay.getAttribute("data-search-sister") || "";
  const Expand = window.EissSearchExpand || null;

  // How many results of this site to show, how many of the sister site's,
  // and how many to load so the type chips can count them (#2483).
  const SHOW = 8;
  const SHOW_SISTER = 3;
  const LOAD = 24;
  const LOAD_SISTER = 6;
  // Chip order. `news` covers news and Belvedere posts.
  const KINDS = ["all", "paper", "person", "conference", "news", "page"];

  let pagefind = null;
  let sisterIndex = null; // Expand.sisterIndex(), null without a sister site
  let pagefindFailed = false;
  let matcher = null; // synonym matcher (#2482), null until loaded or if absent
  let vocab = null;
  let lastFocused = null;
  let debounce = null;
  let current = null; // { query, own[], sister[], partialWords, themes } of the last search
  let activeKind = "all";

  // Listbox state: the rendered option <li>s and the index of the active
  // one (-1 = none). The input owns DOM focus throughout; the active option
  // is communicated to assistive tech via aria-activedescendant.
  let options = [];
  let activeIndex = -1;

  const fetchJson = (url) => fetch(url, { cache: "no-cache" }).then((r) => (r.ok ? r.json() : null)).catch(() => null);

  // A malformed list (it is published from searchVocabulary.js) leaves
  // search without synonyms, never without results.
  const loadVocabulary = async () => {
    if (!Expand) return;
    try {
      vocab = await fetchJson("/data/search-synonyms.json");
      if (vocab) matcher = Expand.buildMatcher(vocab);
    } catch (_) {
      vocab = null;
      matcher = null;
    }
  };

  // One load per page, however many callers race to it (the opening of
  // the dialog and a first keystroke, or a dashboard button).
  let loading = null;
  const loadPagefind = () => {
    if (!loading) {
      loading = (async () => {
        try {
          // Vite/Eleventy must not try to resolve this at build time; the
          // path is a runtime URL on the deployed origin.
          const mod = await import(/* @vite-ignore */ "/pagefind/pagefind.js");
          if (mod.options) {
            await mod.options({ excerptLength: 24 });
          }
          const ownReady = mod.init ? mod.init() : Promise.resolve();
          if (sister && Expand) {
            // Loads in the background once this site's index is up, so
            // Pagefind's shared worker is this origin's. Never awaited here.
            sisterIndex = Expand.sisterIndex(mod, "/pagefind/", sister + "pagefind/", {
              after: ownReady,
              pagefindOptions: { excerptLength: 24 },
            });
            sisterIndex.start();
          }
          await Promise.all([ownReady, loadVocabulary()]);
          pagefind = mod;
        } catch (_) {
          pagefindFailed = true;
        }
        return pagefind;
      })();
    }
    return loading;
  };


  const clearResults = () => {
    resultsEl.replaceChildren();
    options = [];
    activeIndex = -1;
    input.setAttribute("aria-expanded", "false");
    input.removeAttribute("aria-activedescendant");
  };

  const clearExtras = () => {
    themeEl.replaceChildren();
    themeEl.hidden = true;
    filtersEl.replaceChildren();
    filtersEl.hidden = true;
  };

  const setStatus = (message) => {
    statusEl.textContent = message || "";
  };

  // Move the virtual selection. Wraps at both ends. Keeps the active option
  // scrolled into view and mirrors the selection into aria-activedescendant
  // (the input keeps real focus, per the combobox + listbox pattern).
  const setActive = (idx) => {
    if (!options.length) return;
    if (idx < 0) idx = options.length - 1;
    else if (idx >= options.length) idx = 0;
    options.forEach((li, i) => li.setAttribute("aria-selected", i === idx ? "true" : "false"));
    activeIndex = idx;
    const el = options[idx];
    input.setAttribute("aria-activedescendant", el.id);
    el.scrollIntoView({ block: "nearest" });
  };

  const go = (url) => { if (url) window.location.assign(url); };

  // The chip a result belongs to. Profile pages carry kind:person, every other
  // page a type from base.njk. Belvedere posts sit under the News chip.
  const kindOf = (d) => {
    const meta = d.meta || {};
    if (meta.kind === "person") return "person";
    if (meta.type === "belvedere") return "news";
    return KINDS.includes(meta.type) ? meta.type : "page";
  };

  // One listbox option. The option IS the row, with no nested <a>: ARIA
  // forbids focusable descendants inside role="option". Activation happens
  // via Enter on the active option or a click on the row.
  // PROTOTYPE (#site-distinction): ?sv=a|b|c|d picks a design.
  const SV = new URLSearchParams(location.search).get("sv") || "";
  if (SV) overlay.setAttribute("data-sv", SV);
  const SISTER_ROOT = sister.replace(/pagefind\/?$/, "");
  const logoImg = (src, cls, h) => { const i = document.createElement("img"); i.src = src; i.alt = ""; i.className = cls; i.height = h; return i; };
  const nsLogo = (cls) => {
    const w = document.createElement("span"); w.className = "sv-logo " + cls;
    w.appendChild(logoImg(SISTER_ROOT + "assets/images/brand/netsec-lockup-primary-nav.png", "sv-logo-light", 22));
    w.appendChild(logoImg(SISTER_ROOT + "assets/images/brand/netsec-lockup-white-nav.png", "sv-logo-dark", 22));
    return w;
  };
  const nsMark = () => logoImg(SISTER_ROOT + "assets/images/brand/netsec-mark-nav.png", "sv-mark", 16);
  const eissMark = () => logoImg("/assets/favicon.svg", "sv-mark", 16);
  const crumb = (url) => { try { const u = new URL(url); return (u.host + u.pathname).replace(/\.html$/, "").replace(/\/$/, "").split("/").join(" › "); } catch (e) { return url; } };
  const protoDecorate = (nOwn, nOther) => {
    if (!SV) return;
    const group = resultsEl.querySelector(".search-group");
    const label = group && group.querySelector(".search-group-label");
    const sisterRows = group ? [...group.querySelectorAll('[role="option"]')] : [];
    if (SV === "a" && label) {
      label.textContent = "";
      label.append(nsLogo(""), Object.assign(document.createElement("span"), { className: "sv-host", textContent: "Results from netsec-cost.eu" }));
      sisterRows.forEach((li) => { const a = document.createElement("span"); a.className = "sv-ext"; a.textContent = "↗"; a.setAttribute("aria-hidden", "true"); li.appendChild(a); });
    }
    if (SV === "b") {
      sisterRows.forEach((li) => {
        const body = li.querySelector(".search-result-body");
        const src = document.createElement("span"); src.className = "sv-source";
        src.append(nsMark(), Object.assign(document.createElement("span"), { textContent: crumb(li.dataset.url) }));
        body.insertBefore(src, body.firstChild);
      });
    }
    if (SV === "c" || SV === "d") {
      if (label) { label.textContent = ""; label.append(nsMark(), Object.assign(document.createElement("span"), { className: "sv-name", textContent: "NetSec" }), Object.assign(document.createElement("span"), { className: "sv-host", textContent: "netsec-cost.eu" })); }
      // This site's rows as a labelled group too.
      const ownRows = [...resultsEl.querySelectorAll(':scope > [role="option"]')];
      if (ownRows.length) {
        const g = document.createElement("li"); g.className = "search-group search-group--own"; g.setAttribute("role", "none");
        const ul = document.createElement("ul"); ul.className = "search-group-list"; ul.setAttribute("role", "group"); ul.setAttribute("aria-labelledby", "search-group-own");
        const l = document.createElement("li"); l.className = "search-group-label"; l.id = "search-group-own"; l.setAttribute("role", "presentation");
        l.append(eissMark(), Object.assign(document.createElement("span"), { className: "sv-name", textContent: "EISS" }), Object.assign(document.createElement("span"), { className: "sv-host", textContent: "eiss-europa.com" }));
        ul.appendChild(l); ownRows.forEach((r) => ul.appendChild(r)); g.appendChild(ul); resultsEl.insertBefore(g, resultsEl.firstChild);
      }
      if (SV === "c" && nOther && !filtersEl.hidden) {
        const chip = document.createElement("button"); chip.type = "button"; chip.className = "search-filter sv-chip";
        chip.append(nsMark(), document.createTextNode(` NetSec (${nOther})`));
        chip.addEventListener("click", () => group && group.scrollIntoView({ block: "start", behavior: "smooth" }));
        filtersEl.appendChild(chip);
      }
    }
  };

  const renderOption = (d, sisterResult) => {
    const li = document.createElement("li");
    li.className = "search-result";
    li.id = `search-result-${options.length}`;
    li.setAttribute("role", "option");
    li.setAttribute("aria-selected", "false");
    li.dataset.url = d.url;

    const meta = d.meta || {};

    // A person: this site's profile pages (kind:person, #2486) and the
    // NetSec directory's bio stubs in the sister group (kind:bio).
    if (meta.kind === "person" || (sisterResult && meta.kind === "bio")) {
      renderPerson(li, d, meta, sisterResult);
    } else {
      const body = document.createElement("span");
      body.className = "search-result-body";
      const title = document.createElement("span");
      title.className = "search-result-title";
      title.textContent = meta.title ? meta.title.replace(/\s+—\s+NetSec directory$/, "") : d.url;
      body.appendChild(title);
      if (!sisterResult && meta.edition) {
        // A paper's edition, "ESSC 2024" (#2483).
        const edition = document.createElement("span");
        edition.className = "search-result-role";
        edition.textContent = meta.edition;
        body.appendChild(edition);
      }
      appendExcerpt(body, d);
      li.appendChild(body);
    }

    li.addEventListener("click", () => go(li.dataset.url));
    options.push(li);
    return li;
  };

  // Pagefind returns excerpt HTML with <mark> around the hit terms.
  const appendExcerpt = (body, d) => {
    const excerpt = document.createElement("span");
    excerpt.className = "search-result-excerpt";
    // Pagefind returns excerpt HTML with <mark> around the hit terms.
    excerpt.innerHTML = d.excerpt;
    body.appendChild(excerpt);
  };

  // Two letters for a person without a photo: first and last name, with
  // the title ("Dr", "Prof.") left out.
  const initialsOf = (name) => {
    const words = String(name || "")
      .replace(/^(prof(essor)?|dr|mr|mrs|ms|mx)\.?\s+/i, "")
      .split(/\s+/)
      .filter(Boolean);
    if (!words.length) return "";
    const first = words[0][0] || "";
    const last = words.length > 1 ? words[words.length - 1][0] || "" : "";
    return (first + last).toUpperCase();
  };

  // A NetSec bio stub redirects to the directory. Link straight to the
  // member's profile page in the same language instead.
  const netsecProfileUrl = (url) => {
    const m = String(url).match(/\/search\/bios\/(en|fr|de)\/([^/?#.]+)\.html/);
    if (!m) return url;
    return new URL(`/people/${m[2]}${m[1] === "en" ? "" : "." + m[1]}.html`, url).href;
  };

  // The person card (#2486): photo or initials, name, role, affiliation
  // with a flag, and the matched text.
  // Lower case, accents dropped, for comparing a highlighted word with a name.
  const plain = (s) => String(s || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
  // True when every highlighted word of the excerpt is part of the name:
  // the card already shows the name, so the excerpt would only repeat it.
  const onlyNameMatched = (excerpt, name) => {
    const marks = [...String(excerpt || "").matchAll(/<mark>([^<]*)<\/mark>/g)]
      .map((m) => plain(m[1]).replace(/[^\p{L}\p{N}]+/gu, " ").trim())
      .filter(Boolean);
    const words = plain(name).split(/[^\p{L}\p{N}]+/u);
    return marks.length > 0 && marks.every((m) => m.split(" ").every((w) => words.includes(w)));
  };
  const renderPerson = (li, d, meta, sisterResult) => {
    li.classList.add("search-result--person");
    const name = (meta.title || d.url).replace(/\s+—\s+NetSec directory$/, "");

    const avatar = document.createElement("span");
    avatar.className = "search-avatar";
    avatar.setAttribute("aria-hidden", "true");
    const photo = meta.photo ? new URL(meta.photo, sisterResult ? d.url : window.location.href).href : "";
    const initials = document.createElement("span");
    initials.className = "search-avatar-initials";
    initials.textContent = meta.initials || initialsOf(name);
    avatar.appendChild(initials);
    if (photo) {
      const img = document.createElement("img");
      img.src = photo;
      img.alt = "";
      img.loading = "lazy";
      img.decoding = "async";
      // A missing photo falls back to the initials underneath.
      img.addEventListener("error", () => img.remove());
      avatar.appendChild(img);
    }
    li.appendChild(avatar);

    const body = document.createElement("span");
    body.className = "search-result-body";
    const head = document.createElement("span");
    head.className = "search-person-head";
    const title = document.createElement("span");
    title.className = "search-result-title";
    title.textContent = name;
    head.appendChild(title);
    const iso = sisterResult ? meta.country : meta.flag;
    // NetSec stubs give the country as a code. Its name in the page's
    // language labels the flag. NetSec roles end with the English name
    // ("Management Committee · France"), which comes off, since the flag
    // already shows it.
    const regionName = (code, lang) => {
      try { return new Intl.DisplayNames([lang, "en"], { type: "region" }).of(code.toUpperCase()) || ""; } catch (e) { return ""; }
    };
    const sisterIso = sisterResult && /^[a-z]{2}$/.test(iso || "");
    const countryName = sisterIso ? regionName(iso, document.documentElement.lang || "en") : meta.country || "";
    let roleText = sisterResult ? meta.role || meta.position : meta.role;
    const enName = sisterIso ? regionName(iso, "en") : "";
    if (roleText && enName && roleText.endsWith(` · ${enName}`)) roleText = roleText.slice(0, -(enName.length + 3));
    if (roleText) {
      const role = document.createElement("span");
      role.className = "search-person-role";
      role.textContent = roleText;
      head.appendChild(role);
    }
    body.appendChild(head);

    const lines = [];
    if (!sisterResult && meta.responsibility) lines.push(meta.responsibility);
    if (meta.affiliation) lines.push(meta.affiliation);
    if (lines.length || iso) {
      const detail = document.createElement("span");
      detail.className = "search-person-detail";
      if (iso && /^[a-z]{2}$/.test(iso)) {
        const flag = document.createElement("img");
        flag.className = "search-person-flag";
        flag.src = `/assets/images/flags/${iso}.svg`;
        flag.alt = countryName;
        flag.width = 16;
        flag.height = 16;
        flag.loading = "lazy";
        flag.addEventListener("error", () => flag.remove());
        detail.appendChild(flag);
      }
      const text = document.createElement("span");
      text.textContent = lines.join(" · ");
      detail.appendChild(text);
      body.appendChild(detail);
    }

    // A search for the name shows the card alone. A match in the bio, the
    // research themes or the publications adds the excerpt around it.
    if (!onlyNameMatched(d.excerpt, name)) appendExcerpt(body, d);
    li.appendChild(body);
    if (sisterResult && meta.kind === "bio") li.dataset.url = netsecProfileUrl(d.url);
  };

  // The chip row only earns its space when the results mix types.
  const renderFilters = (own) => {
    filtersEl.replaceChildren();
    const counts = { all: own.length };
    own.forEach((d) => { const k = kindOf(d); counts[k] = (counts[k] || 0) + 1; });
    const kinds = KINDS.filter((k) => k !== "all" && counts[k]);
    if (kinds.length < 2) {
      filtersEl.hidden = true;
      activeKind = "all";
      return;
    }
    ["all"].concat(kinds).forEach((k) => {
      const chip = document.createElement("button");
      chip.type = "button";
      chip.className = "search-filter";
      chip.dataset.searchFilter = k;
      chip.setAttribute("aria-pressed", k === activeKind ? "true" : "false");
      // All has no count: it lists the first results, the other chips
      // every loaded result of their type.
      const name = (strings.filters && strings.filters[k]) || k;
      chip.textContent = k === "all" ? name : `${name} (${counts[k]})`;
      filtersEl.appendChild(chip);
    });
    filtersEl.hidden = false;
  };

  const renderTheme = (themes) => {
    themeEl.replaceChildren();
    const key = themes && themes[0];
    const th = key && vocab && vocab.themes && vocab.themes[key];
    const url = th && th.url && (th.url[lang] || th.url.en);
    if (!url) {
      themeEl.hidden = true;
      return;
    }
    const a = document.createElement("a");
    a.href = url;
    a.textContent = strings.themeLink.replace("{theme}", (th.label && (th.label[lang] || th.label.en)) || key);
    themeEl.appendChild(a);
    themeEl.hidden = false;
  };

  const renderResults = () => {
    clearResults();
    const { own, sister: other, partialWords, themes } = current;
    renderTheme(themes);
    if (!own.length && !other.length) {
      filtersEl.hidden = true;
      setStatus(strings.noResults);
      return;
    }
    renderFilters(own);
    // A chip shows every loaded result of its type, as its count says.
    const shownOwn = activeKind === "all" ? own.slice(0, SHOW) : own.filter((d) => kindOf(d) === activeKind);
    const shownOther = activeKind === "all" ? other.slice(0, SHOW_SISTER) : [];
    const total = shownOwn.length + shownOther.length;
    // Say how many came back (RGAA 7.5): the listbox appearing is silent.
    const count = strings.results.replace("{n}", String(total));
    setStatus(partialWords ? `${strings.partial.replace("{words}", partialWords.join(", "))} ${count}` : count);

    const frag = document.createDocumentFragment();
    shownOwn.forEach((d) => frag.appendChild(renderOption(d, false)));
    if (shownOther.length) {
      // The sister site's results as a labelled group of the listbox, in
      // the shape ARIA allows inside a <ul role="listbox">: a
      // presentational <li> holding a <ul role="group"> whose first item
      // is its presentational label.
      const group = document.createElement("li");
      group.className = "search-group";
      group.setAttribute("role", "none");
      const list = document.createElement("ul");
      list.className = "search-group-list";
      list.setAttribute("role", "group");
      list.setAttribute("aria-labelledby", "search-group-sister");
      const label = document.createElement("li");
      label.className = "search-group-label";
      label.id = "search-group-sister";
      label.setAttribute("role", "presentation");
      label.textContent = strings.fromSister;
      list.appendChild(label);
      shownOther.forEach((d) => list.appendChild(renderOption(d, true)));
      group.appendChild(list);
      frag.appendChild(group);
    }
    resultsEl.appendChild(frag);
    protoDecorate(shownOwn.length, shownOther.length);
    activeIndex = -1;
    input.removeAttribute("aria-activedescendant");
    input.setAttribute("aria-expanded", "true");
  };

  // One query: the query itself, its synonym variants (#2482), and when
  // nothing has every word, each word on its own (#2481).
  const searchOnce = async (term) => {
    const query = term.trim();
    clearResults();
    clearExtras();
    activeKind = "all";
    current = null;
    if (!query) {
      setStatus("");
      return;
    }
    const pf = await loadPagefind();
    if (!pf) {
      setStatus(strings.unavailable);
      return;
    }
    setStatus(strings.searching);
    const expansion = matcher ? Expand.expand(query, matcher) : { variants: [], themes: [] };
    // This site and the sister site, searched apart and in parallel: the
    // query, its synonym variants (#2482), and each word alone when no
    // page of that site has them all (#2481).
    const ownSearch = (q) => pf.search(q).then((r) => r.results);
    const [mine, theirs] = await Promise.all([
      Expand ? Expand.searchAll(ownSearch, query, matcher) : ownSearch(query).then((results) => ({ results, partialWords: null })),
      sisterIndex ? Expand.searchAll(sisterIndex.search, query, matcher) : { results: [] },
    ]);
    // A newer keystroke may have superseded this query while awaiting.
    if (input.value.trim() !== query) return;
    const [own, other] = await Promise.all([
      Promise.all(mine.results.slice(0, LOAD).map((r) => r.data())),
      sisterIndex ? sisterIndex.load(theirs.results, LOAD_SISTER) : [],
    ]);
    if (input.value.trim() !== query) return;
    // Pages of the sister site with only some of the words are left out
    // when this site has pages with all of them.
    const sisterPartialOnly = theirs.partialWords && mine.results.length && !mine.partialWords;
    const sisterShown = sisterPartialOnly ? [] : Expand ? Expand.uniqueTitles(other) : other;
    current = {
      query,
      own,
      sister: sisterShown,
      partialWords: mine.partialWords || (!own.length && sisterShown.length ? theirs.partialWords : null),
      themes: expansion.themes,
    };
    renderResults();
  };
  // An error in a search leaves a message, never "Searching…" for good.
  const runQuery = async (term) => {
    try {
      await searchOnce(term);
    } catch (_) {
      if (input.value.trim() === term.trim()) setStatus(strings.failed);
    }
  };


  // A chip re-renders from the results in hand, so the ranking is untouched.
  filtersEl.addEventListener("click", (e) => {
    const chip = e.target.closest("[data-search-filter]");
    if (!chip || !current) return;
    activeKind = chip.dataset.searchFilter;
    renderResults();
    const again = filtersEl.querySelector(`[data-search-filter="${activeKind}"]`);
    if (again) again.focus();
  });

  // Focusable elements inside the dialog. Results are NOT here — they are
  // reached with the arrow keys via aria-activedescendant, not Tab.
  // In document order: the input, the close button, then the theme link and
  // the type chips when shown.
  const focusables = () => Array.from(dialog.querySelectorAll("input, button, a[href]"))
    .filter((el) => !el.disabled && !el.closest("[hidden]"));

  // Seal the rest of the page off while the dialog is open: `inert` removes
  // it from the tab order and the accessibility tree, so aria-modal is
  // truthful and Tab can only land on the dialog's own controls.
  const setBackgroundInert = (on) => {
    Array.prototype.forEach.call(document.body.children, (el) => {
      if (el === overlay) return;
      const tag = el.tagName;
      if (tag === "SCRIPT" || tag === "TEMPLATE" || tag === "NOSCRIPT") return;
      if (on) el.setAttribute("inert", "");
      else el.removeAttribute("inert");
    });
  };

  const open = () => {
    if (!overlay.hidden) return;
    lastFocused = document.activeElement;
    overlay.hidden = false;
    document.body.classList.add("search-open");
    setBackgroundInert(true);
    input.setAttribute("aria-expanded", "false");
    // Warm the index as soon as the modal opens, before the first keystroke.
    loadPagefind();
    requestAnimationFrame(() => input.focus());
  };

  const close = () => {
    if (overlay.hidden) return;
    overlay.hidden = true;
    document.body.classList.remove("search-open");
    setBackgroundInert(false);
    input.value = "";
    clearResults();
    clearExtras();
    current = null;
    setStatus("");
    if (lastFocused && typeof lastFocused.focus === "function") {
      lastFocused.focus();
    }
  };

  // A trigger with data-search-query opens the box with that query run, as
  // the dashboard's "Search everywhere" row does (#2485).
  triggers.forEach((btn) => btn.addEventListener("click", (e) => {
    const query = btn.getAttribute("data-search-query");
    if (btn.tagName === "A") e.preventDefault();
    open();
    if (query) {
      input.value = query;
      runQuery(query);
    }
  }));
  if (closeBtn) closeBtn.addEventListener("click", close);

  overlay.addEventListener("click", (e) => {
    // Click on the backdrop (outside the dialog) closes. Only the overlay
    // itself is the backdrop: a chip re-renders the row it sits in, so by
    // the time the click reaches here its target is no longer in the dialog.
    if (e.target === overlay) close();
  });

  input.addEventListener("input", () => {
    window.clearTimeout(debounce);
    const value = input.value;
    debounce = window.setTimeout(() => runQuery(value), 180);
  });

  // Combobox key handling on the input: move / follow the listbox selection.
  input.addEventListener("keydown", (e) => {
    if (!options.length) return;
    switch (e.key) {
      case "ArrowDown": e.preventDefault(); setActive(activeIndex + 1); break;
      case "ArrowUp": e.preventDefault(); setActive(activeIndex - 1); break;
      case "Home": e.preventDefault(); setActive(0); break;
      case "End": e.preventDefault(); setActive(options.length - 1); break;
      case "Enter":
        if (activeIndex >= 0 && options[activeIndex]) {
          e.preventDefault();
          go(options[activeIndex].dataset.url);
        }
        break;
      default: break;
    }
  });

  // Focus trap: keep Tab within the dialog. `inert` on the background
  // already does this in modern browsers; this is the explicit belt-and-
  // braces for the wrap-around at each end.
  overlay.addEventListener("keydown", (e) => {
    if (e.key !== "Tab") return;
    const f = focusables();
    if (!f.length) return;
    const first = f[0];
    const last = f[f.length - 1];
    if (e.shiftKey && document.activeElement === first) {
      e.preventDefault();
      last.focus();
    } else if (!e.shiftKey && document.activeElement === last) {
      e.preventDefault();
      first.focus();
    }
  });

  document.addEventListener("keydown", (e) => {
    // Cmd/Ctrl-K opens from anywhere.
    if ((e.metaKey || e.ctrlKey) && (e.key === "k" || e.key === "K")) {
      e.preventDefault();
      open();
      return;
    }
    // No single-key "/" shortcut: a one-character shortcut fires on speech
    // input and stray keypresses and cannot be switched off (RGAA 12.10).
    if (e.key === "Escape" && !overlay.hidden) {
      close();
    }
  });
})();
