/* Reading lists (#2526).
 *
 * A reader saves papers from the Anthology to a list kept in their own
 * browser (localStorage, key `eiss-reading-list`, described in the privacy
 * notice §4). Nothing is sent to EISS. The list page orders, names, shares
 * and exports it.
 *
 * Three parts:
 *   - Save buttons: `[data-reading-add="<slug>"]` rendered on paper and author
 *     pages, plus an icon button added to each row of the by-paper view. They
 *     ship hidden and appear here, so a reader without JS sees no dead button.
 *   - `[data-reading-link]`: a "Reading list (n)" link, shown once n > 0.
 *   - The list page, `[data-reading-page]`, built from the stored slugs and
 *     /data/reading-index.json. A shared link carries short codes instead of
 *     slugs (?r=k3f9a.x81bq&t=name), and shows that list read-only.
 *
 * The pure functions are exported for scripts/test-reading-list.mjs.
 */
(function (root, factory) {
  var api = factory();
  if (typeof module === "object" && module.exports) module.exports = api;
  else api.boot(root);
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";

  var KEY = "eiss-reading-list";
  var MAX = 200;
  var MIME = { bib: "application/x-bibtex", ris: "application/x-research-info-systems" };

  // ---- Pure state helpers ------------------------------------------------

  function clean(raw) {
    var out = { title: "", items: [] };
    if (!raw || typeof raw !== "object") return out;
    if (typeof raw.title === "string") out.title = raw.title.slice(0, 120);
    var seen = {};
    (Array.isArray(raw.items) ? raw.items : []).forEach(function (s) {
      if (typeof s !== "string" || !s || seen[s] || out.items.length >= MAX) return;
      seen[s] = true;
      out.items.push(s);
    });
    return out;
  }

  function read(storage) {
    try { return clean(JSON.parse(storage.getItem(KEY) || "null")); } catch (e) { return clean(null); }
  }

  function write(storage, state) {
    try {
      if (!state.items.length && !state.title) storage.removeItem(KEY);
      else storage.setItem(KEY, JSON.stringify({ v: 1, title: state.title, items: state.items }));
      return true;
    } catch (e) { return false; }
  }

  // Returns false when the list is full and the slug could not be added.
  function toggle(state, slug) {
    var i = state.items.indexOf(slug);
    if (i >= 0) { state.items.splice(i, 1); return true; }
    if (state.items.length >= MAX) return false;
    state.items.push(slug);
    return true;
  }

  function move(state, i, delta) {
    var j = i + delta;
    if (i < 0 || j < 0 || i >= state.items.length || j >= state.items.length) return false;
    var tmp = state.items[i];
    state.items[i] = state.items[j];
    state.items[j] = tmp;
    return true;
  }

  // Adds the slugs not already there, in order, up to MAX.
  function merge(state, slugs) {
    var added = 0;
    slugs.forEach(function (s) {
      if (state.items.indexOf(s) < 0 && state.items.length < MAX) { state.items.push(s); added++; }
    });
    return added;
  }

  // index: the parsed reading-index.json, { papers: { slug: [code, ...] } }.
  function shareQuery(state, index) {
    var codes = state.items
      .map(function (s) { return index.papers[s] && index.papers[s][0]; })
      .filter(Boolean);
    var q = "r=" + codes.join(".");
    if (state.title) q += "&t=" + encodeURIComponent(state.title);
    return "?" + q;
  }

  function codeMap(index) {
    var m = {};
    Object.keys(index.papers).forEach(function (s) { m[index.papers[s][0]] = s; });
    return m;
  }

  // Returns null when the query carries no list.
  function parseShare(search, index) {
    var params = new URLSearchParams(search || "");
    if (!params.has("r")) return null;
    var byCode = codeMap(index);
    var slugs = [];
    var missing = 0;
    params.get("r").split(".").forEach(function (c) {
      c = c.trim().toLowerCase();
      if (!c) return;
      var s = byCode[c];
      if (!s) { missing++; return; }
      if (slugs.indexOf(s) < 0 && slugs.length < MAX) slugs.push(s);
    });
    return { title: (params.get("t") || "").slice(0, 120), items: slugs, missing: missing };
  }

  // cites: the parsed citations.json, { slug: { bib, ris } }.
  function exportText(slugs, cites, fmt) {
    var parts = slugs.map(function (s) { return cites[s] && cites[s][fmt]; }).filter(Boolean);
    // BibTeX entries are separated by a blank line. RIS records end with their
    // own ER line and CRLF, so they concatenate as they are.
    return { text: parts.join(fmt === "bib" ? "\n\n" : ""), count: parts.length };
  }

  function fileName(title, fmt) {
    var base = (title || "")
      .normalize("NFD").replace(/[\u0300-\u036f]/g, "")
      .toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 60);
    return (base || "eiss-reading-list") + "." + fmt;
  }

  function fill(tpl, vars) {
    return String(tpl || "").replace(/\{(\w+)\}/g, function (m, k) { return vars[k] != null ? vars[k] : m; });
  }

  // ---- Browser -----------------------------------------------------------

  function boot(win) {
    var doc = win.document;
    var script = doc.currentScript;
    var cfg = (script && script.dataset) || {};
    var store = win.localStorage;
    var hasStorage = (function () {
      try { store.setItem(KEY + "-probe", "1"); store.removeItem(KEY + "-probe"); return true; } catch (e) { return false; }
    })();
    if (!hasStorage) return; // Private modes that refuse storage: no buttons at all.

    var live;
    function announce(msg) {
      if (!live) {
        live = doc.createElement("span");
        live.className = "sr-only";
        live.setAttribute("role", "status");
        doc.body.appendChild(live);
      }
      live.textContent = "";
      win.setTimeout(function () { live.textContent = msg; }, 50);
    }

    var ICON = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width="1em" height="1em" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><path d="m19 21-7-4-7 4V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2v16z"/></svg>';

    // Icon buttons on the by-paper rows, added here to keep 500 buttons out
    // of the HTML.
    doc.querySelectorAll("[data-paper-entry][id^='paper-']").forEach(function (li) {
      var card = li.querySelector(".paper-card");
      if (!card || card.querySelector("[data-reading-add]")) return;
      var b = doc.createElement("button");
      b.type = "button";
      b.className = "reading-save";
      b.setAttribute("data-reading-add", li.id.slice(6));
      b.setAttribute("aria-label", cfg.save || "Save to reading list");
      b.innerHTML = ICON;
      card.classList.add("paper-card--save");
      card.appendChild(b);
    });

    function syncButtons() {
      var state = read(store);
      doc.querySelectorAll("[data-reading-add]").forEach(function (b) {
        var on = state.items.indexOf(b.getAttribute("data-reading-add")) >= 0;
        b.hidden = false;
        b.setAttribute("aria-pressed", String(on));
        b.title = on ? (cfg.saved || "Saved") : (cfg.save || "Save");
      });
      doc.querySelectorAll("[data-reading-link]").forEach(function (a) {
        a.hidden = state.items.length === 0;
        if (cfg.listHref) a.href = cfg.listHref;
        var label = a.querySelector("[data-reading-link-label]") || a;
        label.textContent = fill(cfg.listLink || "Reading list ({n})", { n: state.items.length });
      });
    }

    doc.addEventListener("click", function (ev) {
      var b = ev.target.closest && ev.target.closest("[data-reading-add]");
      if (!b) return;
      ev.preventDefault();
      var state = read(store);
      var slug = b.getAttribute("data-reading-add");
      var was = state.items.indexOf(slug) >= 0;
      if (!toggle(state, slug)) return;
      write(store, state);
      syncButtons();
      if (!was) announce(cfg.saved || "Saved");
      if (page) page.refresh();
    });

    // Another tab changed the list.
    win.addEventListener("storage", function (ev) {
      if (ev.key !== KEY && ev.key !== null) return;
      syncButtons();
      if (page) page.refresh();
    });

    var page = initPage(win, doc, store, cfg, announce, syncButtons);
    syncButtons();
  }

  function initPage(win, doc, store, cfg, announce, syncButtons) {
    var el = doc.querySelector("[data-reading-page]");
    if (!el) return null;
    var msg = el.dataset;
    var $ = function (sel) { return el.querySelector(sel); };
    var status = $("[data-reading-status]");
    var list = $("[data-reading-items]");
    var tools = $("[data-reading-tools]");
    var empty = $("[data-reading-empty]");
    var foot = $("[data-reading-foot]");
    var nameInput = $("[data-reading-name]");
    var index = null;
    var cites = null;
    var shared = null;

    status.textContent = msg.msgLoading || "";

    function count(n) { return fill(n === 1 ? msg.msgCountOne : msg.msgCountMany, { n: n }); }

    function current() { return shared || read(store); }

    function item(slug, i, n, mine) {
      var e = index.papers[slug];
      var li = doc.createElement("li");
      li.className = "reading-item";
      li.setAttribute("data-slug", slug);
      var body = doc.createElement("div");
      body.className = "reading-item-body";
      var h = doc.createElement("h2");
      h.className = "reading-item-title";
      h.lang = "en";
      var a = doc.createElement("a");
      a.href = e[5];
      a.textContent = e[1];
      h.appendChild(a);
      var meta = doc.createElement("p");
      meta.className = "reading-item-meta";
      meta.lang = "en";
      meta.textContent = [e[2], (e[3] + " " + (e[4] || "")).trim()].filter(Boolean).join(" · ");
      body.appendChild(h);
      body.appendChild(meta);
      li.appendChild(body);
      if (mine) {
        var ctl = doc.createElement("div");
        ctl.className = "reading-item-controls";
        [["up", -1, "M18 15l-6-6-6 6", msg.msgUp], ["down", 1, "M6 9l6 6 6-6", msg.msgDown], ["remove", 0, "M18 6 6 18M6 6l12 12", msg.msgRemove]].forEach(function (d) {
          var b = doc.createElement("button");
          b.type = "button";
          b.className = "reading-item-btn";
          b.setAttribute("data-act", d[0]);
          b.setAttribute("aria-label", fill(d[3], { title: e[1] }));
          b.title = fill(d[3], { title: e[1] });
          b.innerHTML = '<svg viewBox="0 0 24 24" width="1em" height="1em" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><path d="' + d[2] + '"/></svg>';
          if ((d[0] === "up" && i === 0) || (d[0] === "down" && i === n - 1)) b.disabled = true;
          ctl.appendChild(b);
        });
        li.appendChild(ctl);
      }
      return li;
    }

    function render(focus) {
      if (!index) return;
      var state = current();
      var mine = !shared;
      var slugs = state.items.filter(function (s) { return index.papers[s]; });
      list.textContent = "";
      slugs.forEach(function (s, i) { list.appendChild(item(s, i, slugs.length, mine)); });
      var has = slugs.length > 0;
      tools.hidden = !has && mine;
      foot.hidden = !has;
      empty.hidden = has || !mine;
      list.hidden = !has;
      el.querySelectorAll("[data-reading-mine-only]").forEach(function (n) { n.hidden = !mine; });
      $("[data-reading-take]").hidden = mine;
      $("[data-reading-mine]").hidden = mine;
      var sharedName = $("[data-reading-shared-name]");
      sharedName.hidden = !(shared && shared.title);
      sharedName.textContent = shared ? shared.title : "";
      if (mine && doc.activeElement !== nameInput) nameInput.value = state.title;
      var note = count(slugs.length);
      if (shared && shared.missing) note += ". " + fill(msg.msgMissing, { n: shared.missing });
      status.textContent = has ? note : "";
      if (focus) {
        var target = focus.slug && list.querySelector('[data-slug="' + focus.slug + '"] [data-act="' + focus.act + '"]');
        if (target && target.disabled) target = list.querySelector('[data-slug="' + focus.slug + '"] [data-act]:not([disabled])');
        if (!target && focus.next) target = list.querySelector('[data-slug="' + focus.next + '"] [data-act="remove"]');
        (target || doc.querySelector("[data-reading-h1]")).focus();
      }
    }

    function setHeader() {
      ["[data-reading-h1]", "[data-reading-lede]"].forEach(function (sel) {
        var n = doc.querySelector(sel);
        if (n && shared) n.textContent = n.getAttribute("data-shared");
      });
      var h1 = doc.querySelector("[data-reading-h1]");
      if (h1) h1.tabIndex = -1;
    }

    list.addEventListener("click", function (ev) {
      var b = ev.target.closest("[data-act]");
      if (!b || shared) return;
      var li = b.closest("[data-slug]");
      var state = read(store);
      var i = state.items.indexOf(li.getAttribute("data-slug"));
      var act = b.getAttribute("data-act");
      var focus = { slug: li.getAttribute("data-slug"), act: act };
      if (act === "remove") {
        var nextLi = li.nextElementSibling || li.previousElementSibling;
        focus = { next: nextLi && nextLi.getAttribute("data-slug") };
        state.items.splice(i, 1);
      } else {
        move(state, i, act === "up" ? -1 : 1);
      }
      write(store, state);
      syncButtons();
      render(focus);
      if (act === "remove" && !state.items.length) announce(msg.msgCleared);
    });

    var nameTimer;
    nameInput.addEventListener("input", function () {
      win.clearTimeout(nameTimer);
      nameTimer = win.setTimeout(function () {
        var state = read(store);
        state.title = nameInput.value.slice(0, 120);
        write(store, state);
      }, 300);
    });

    $("[data-reading-copy]").addEventListener("click", function () {
      var btn = this;
      var url = win.location.origin + win.location.pathname + shareQuery(read(store), index);
      var label = btn.querySelector("[data-reading-copy-label]");
      var rest = label.getAttribute("data-rest") || label.textContent;
      label.setAttribute("data-rest", rest);
      function done() {
        label.textContent = msg.msgCopied;
        announce(msg.msgCopied);
        win.clearTimeout(btn._t);
        btn._t = win.setTimeout(function () { label.textContent = rest; }, 2000);
      }
      if (win.navigator.clipboard && win.navigator.clipboard.writeText) {
        win.navigator.clipboard.writeText(url).then(done, function () { win.prompt("", url); });
      } else {
        win.prompt("", url);
      }
    });

    el.querySelectorAll("[data-reading-export]").forEach(function (btn) {
      btn.addEventListener("click", function () {
        var fmt = btn.getAttribute("data-reading-export");
        var state = current();
        function run() {
          var out = exportText(state.items, cites, fmt);
          if (!out.count) return;
          var blob = new Blob([out.text], { type: MIME[fmt] + ";charset=utf-8" });
          var href = URL.createObjectURL(blob);
          var a = doc.createElement("a");
          a.href = href;
          a.download = fileName(state.title, fmt);
          doc.body.appendChild(a);
          a.click();
          doc.body.removeChild(a);
          win.setTimeout(function () { URL.revokeObjectURL(href); }, 0);
        }
        if (cites) return run();
        btn.disabled = true;
        win.fetch("/data/citations.json")
          .then(function (r) { if (!r.ok) throw new Error("HTTP " + r.status); return r.json(); })
          .then(function (json) { cites = json; btn.disabled = false; run(); })
          .catch(function () { btn.disabled = false; status.textContent = msg.msgUnavailable; });
      });
    });

    $("[data-reading-take]").addEventListener("click", function () {
      var state = read(store);
      merge(state, shared.items);
      if (!state.title && shared.title) state.title = shared.title;
      write(store, state);
      syncButtons();
      announce(msg.msgSharedSaved);
      status.textContent = msg.msgSharedSaved;
      if (state.items.length >= 200) status.textContent += ". " + fill(msg.msgFull, { n: 200 });
    });

    $("[data-reading-clear]").addEventListener("click", function () {
      if (!win.confirm(msg.msgClearConfirm)) return;
      write(store, { title: "", items: [] });
      syncButtons();
      render({});
      announce(msg.msgCleared);
    });

    win.fetch("/data/reading-index.json")
      .then(function (r) { if (!r.ok) throw new Error("HTTP " + r.status); return r.json(); })
      .then(function (json) {
        index = json;
        shared = parseShare(win.location.search, index);
        setHeader();
        render();
      })
      .catch(function () { status.textContent = msg.msgUnavailable; });

    return { refresh: function () { render(); } };
  }

  return {
    KEY: KEY, MAX: MAX,
    clean: clean, read: read, write: write, toggle: toggle, move: move, merge: merge,
    shareQuery: shareQuery, parseShare: parseShare, exportText: exportText,
    fileName: fileName, fill: fill, boot: boot,
  };
});
