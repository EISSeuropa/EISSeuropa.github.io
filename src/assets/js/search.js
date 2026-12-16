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
// open, Tab trapped between the input and the close button) and the input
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
      searching: "Searching…",
      results: "Results: {n}",
      partial: "No page has all of these words. Showing pages with: {words}.",
      fromSister: "From netsec-cost.eu",
      themeLink: "Papers on {theme} in the Anthology Atlas",
      filters: { all: "All", paper: "Papers", person: "People", conference: "Conferences", news: "News and Belvedere", page: "Other pages" },
    }, parsed);
  })();

  const themeEl = overlay.querySelector("[data-search-theme]");
  const filtersEl = overlay.querySelector("[data-search-filters]");
  // The sister site's index (#2480), merged when both run the same Pagefind.
  const sister = overlay.getAttribute("data-search-sister") || "";
  const sisterOrigin = sister ? new URL(sister).origin : "";
  const Expand = window.EissSearchExpand || null;

  // How many results of this site to show, how many of the sister site's,
  // and how many to load so the type chips can count them (#2483).
  const SHOW = 8;
  const SHOW_SISTER = 3;
  const LOAD = 24;
  // Chip order. `news` covers news and Belvedere posts.
  const KINDS = ["all", "paper", "person", "conference", "news", "page"];

  let pagefind = null;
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

  // Merge the sister index only when both entry files report the same
  // Pagefind version: indexes from different versions may not read each
  // other. link-check.yml raises an IT alert when they differ.
  const mergeSister = async (mod) => {
    if (!sister || typeof mod.mergeIndex !== "function") return;
    try {
      const [own, other] = await Promise.all([
        fetchJson("/pagefind/pagefind-entry.json"),
        fetchJson(sister + "pagefind/pagefind-entry.json"),
      ]);
      if (!own || !other || own.version !== other.version) return;
      await mod.mergeIndex(sister + "pagefind/");
    } catch (_) {
      // Search carries on with this site's index.
    }
  };

  const loadVocabulary = async () => {
    if (!Expand) return;
    vocab = await fetchJson("/data/search-synonyms.json");
    if (vocab) matcher = Expand.buildMatcher(vocab);
  };

  const loadPagefind = async () => {
    if (pagefind || pagefindFailed) return pagefind;
    try {
      // Vite/Eleventy must not try to resolve this at build time; the path
      // is a runtime URL on the deployed origin.
      const mod = await import(/* @vite-ignore */ "/pagefind/pagefind.js");
      if (mod.options) {
        await mod.options({ excerptLength: 24 });
      }
      await Promise.all([mergeSister(mod), loadVocabulary()]);
      pagefind = mod;
    } catch (_) {
      pagefindFailed = true;
    }
    return pagefind;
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

  // The chip a result belongs to. Bio stubs carry kind:person, every other
  // page a type from base.njk. Belvedere posts sit under the News chip.
  const kindOf = (d) => {
    const meta = d.meta || {};
    if (meta.kind === "person") return "person";
    if (meta.type === "belvedere") return "news";
    return KINDS.includes(meta.type) ? meta.type : "page";
  };

  // A person can have two pages on the sister site (a profile and a
  // search stub). One line each in the group is enough.
  const uniqueTitles = (hits) => {
    const seen = new Set();
    return hits.filter((d) => {
      const key = String((d.meta && d.meta.title) || d.url).toLowerCase();
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    });
  };
  const isSister = (d) => !!sisterOrigin && String(d.url || "").indexOf(sisterOrigin) === 0;

  // One listbox option. The option IS the row, with no nested <a>: ARIA
  // forbids focusable descendants inside role="option". Activation happens
  // via Enter on the active option or a click on the row.
  const renderOption = (d, sisterResult) => {
    const li = document.createElement("li");
    li.className = "search-result";
    li.id = `search-result-${options.length}`;
    li.setAttribute("role", "option");
    li.setAttribute("aria-selected", "false");
    li.dataset.url = d.url;

    const meta = d.meta || {};

    // People results (bio stubs) carry a headshot + role as Pagefind
    // metadata; render a thumbnail and a role pill. Only this site's person
    // results get a thumbnail. Regular pages otherwise show whatever image
    // Pagefind auto-extracts first (a board member's face on /board, a
    // speaker on /YYYY, a logo elsewhere), which reads as wrong, and the
    // sister site's image paths are relative to that site.
    if (!sisterResult && meta.image && meta.kind === "person") {
      const img = document.createElement("img");
      img.className = "search-result-thumb";
      img.src = meta.image;
      img.alt = "";
      img.loading = "lazy";
      li.appendChild(img);
    }

    const body = document.createElement("span");
    body.className = "search-result-body";

    const title = document.createElement("span");
    title.className = "search-result-title";
    title.textContent = meta.title ? meta.title.replace(/\s+—\s+NetSec directory$/, "") : d.url;
    body.appendChild(title);

    if (!sisterResult && meta.role) {
      const role = document.createElement("span");
      role.className = "search-result-role";
      role.textContent = meta.responsibility ? `${meta.role} · ${meta.responsibility}` : meta.role;
      body.appendChild(role);
    } else if (!sisterResult && meta.edition) {
      // A paper's edition, "ESSC 2024" (#2483).
      const edition = document.createElement("span");
      edition.className = "search-result-role";
      edition.textContent = meta.edition;
      body.appendChild(edition);
    }

    const excerpt = document.createElement("span");
    excerpt.className = "search-result-excerpt";
    // Pagefind returns excerpt HTML with <mark> around the hit terms.
    excerpt.innerHTML = d.excerpt;
    body.appendChild(excerpt);

    li.appendChild(body);
    li.addEventListener("click", () => go(d.url));
    options.push(li);
    return li;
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
      chip.textContent = `${(strings.filters && strings.filters[k]) || k} (${counts[k]})`;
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
      // The sister site's results as a labelled group of the listbox.
      const group = document.createElement("li");
      group.className = "search-group";
      group.setAttribute("role", "group");
      group.setAttribute("aria-labelledby", "search-group-sister");
      const label = document.createElement("span");
      label.className = "search-group-label";
      label.id = "search-group-sister";
      label.textContent = strings.fromSister;
      const list = document.createElement("ul");
      list.className = "search-group-list";
      list.setAttribute("role", "none");
      shownOther.forEach((d) => list.appendChild(renderOption(d, true)));
      group.appendChild(label);
      group.appendChild(list);
      frag.appendChild(group);
    }
    resultsEl.appendChild(frag);
    activeIndex = -1;
    input.removeAttribute("aria-activedescendant");
    input.setAttribute("aria-expanded", "true");
  };

  const resultsOf = (searches) => searches.map((s) => (s && s.results) || []);

  // One query: the query itself, its synonym variants (#2482), and when
  // nothing has every word, each word on its own (#2481).
  const runQuery = async (term) => {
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
    const searches = await Promise.all([query].concat(expansion.variants).map((q) => pf.search(q)));
    const merged = Expand ? Expand.mergeResults(resultsOf(searches)) : resultsOf(searches)[0];
    // A newer keystroke may have superseded this query while awaiting.
    if (input.value.trim() !== query) return;
    let data = await Promise.all(merged.slice(0, LOAD).map((r) => r.data()));
    let own = data.filter((d) => !isSister(d));
    let sisterHits = data.filter(isSister);
    // No page on this site has every word: each word on its own, pages
    // with more of the words first. The sister site's full matches stay
    // when it has some.
    let partialWords = null;
    if (!own.length && Expand) {
      const words = Expand.partialTerms(query);
      if (words.length) {
        const perWord = await Promise.all(words.map((w) => pf.search(w)));
        const lists = resultsOf(perWord);
        const partial = Expand.mergeResults(lists, true);
        data = await Promise.all(partial.slice(0, LOAD).map((r) => r.data()));
        own = data.filter((d) => !isSister(d));
        const fromPartial = !sisterHits.length;
        if (fromPartial) sisterHits = data.filter(isSister);
        if (own.length || (fromPartial && sisterHits.length)) {
          partialWords = words.filter((w, i) => lists[i].length);
        }
      }
    }
    if (input.value.trim() !== query) return;
    current = {
      query,
      own,
      sister: uniqueTitles(sisterHits),
      partialWords: partialWords && partialWords.length ? partialWords : null,
      themes: expansion.themes,
    };
    renderResults();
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
