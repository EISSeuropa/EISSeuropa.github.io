/* Topic search in the Anthology's by-person view (#2523).
 *
 * "Who has presented on drone warfare?" The reader types a topic, and the
 * authors whose papers match it are listed with the matching papers, most
 * relevant first. Matching runs here, over /data/anthology-topics.json
 * (src/_data/anthologyTopics.js), which is fetched only when a reader first
 * types a topic, as is the site search's synonym vocabulary
 * (/data/search-synonyms.json), so "UAV" also finds papers on drones.
 *
 * The matching is pure and exported for Node (scripts/test-anthology-topic.mjs).
 * The rest only runs in a browser, on a page with [data-topic-search].
 *
 * Scoring. The query becomes concepts: each synonym group it names (with all
 * the group's terms as alternatives, and its theme when it has one), and
 * each other word of three letters or more that is not a stop word. A paper
 * scores 3 for a concept found in its title and 1 in its abstract (0.5 for a
 * related theme alone, which never makes a match on its own), times the concept's rarity in the corpus, so "drone" counts for
 * more than "warfare" in "drone warfare". It matches when it has every
 * concept. When fewer than eight papers have every concept, papers with
 * some of them follow, below every full match. If none has every concept,
 * the papers with some of them are shown, and the results say so. An author's score is their best paper's
 * score plus a third of the others', weighted a little towards recent
 * papers, so one strong paper outranks several weak ones.
 */
(function (root, factory) {
  var api = factory();
  if (typeof module === "object" && module.exports) module.exports = api;
  else root.EissAnthologyTopic = api;
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";

  var FEW = 8; // below this many full matches, partial matches are added
  var STOP = ("the and for with from into over under about between among against during after before " +
    "its their this that these those are was were has have had not but how why what when where which who " +
    "les des une pour dans sur avec par aux der die das und mit von fur den dem ein eine").split(" ");

  function normalise(s) {
    return String(s || "")
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .replace(/[\u2010-\u2015\u2212]/g, "-")
      .replace(/[\u2019`]/g, "'")
      .toLowerCase();
  }
  function escapeRe(s) {
    return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  }
  // A term as a pattern: it starts at a word boundary, and a single word may
  // carry an ending ("drone" finds "drones", "deter" finds "deterrence"),
  // except a short word, which must stand alone.
  function termPattern(term) {
    var t = normalise(term).trim().replace(/\s+/g, " ");
    var tail = t.indexOf(" ") < 0 && t.length < 4 ? "(?![\\p{L}\\p{N}])" : "";
    return new RegExp("(?:^|[^\\p{L}\\p{N}])" + escapeRe(t).replace(/ /g, "[\\s-]+") + tail, "u");
  }

  // The concepts of a query. `expand` is EissSearchExpand, when loaded.
  function concepts(query, expand, matcher) {
    var out = [];
    var words = String(query || "").split(/\s+/).map(function (w) {
      return w.replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, "");
    }).filter(Boolean);
    var covered = {};
    if (expand && matcher) {
      var found = expand.findMatches(words.join(" "), matcher).found;
      found.forEach(function (m) {
        for (var i = m.start; i < m.end; i++) covered[i] = true;
        var g = m.entry.group;
        out.push({ label: words.slice(m.start, m.end).join(" "), patterns: g.terms.map(termPattern), theme: g.theme || null });
      });
    }
    words.forEach(function (w, i) {
      if (covered[i]) return;
      var n = normalise(w);
      if (n.length < 3 && !/^\p{Lu}{2}$/u.test(w)) return;
      if (STOP.indexOf(n) >= 0) return;
      out.push({ label: w, patterns: [termPattern(w)], theme: null });
    });
    return out;
  }

  // Precomputed, normalised text of each paper.
  function prepare(index) {
    return {
      authors: index.authors,
      papers: index.papers.map(function (p) {
        return { raw: p, title: normalise(p[0]), abstract: normalise(p[1]), themes: p[2], year: p[3] };
      }),
    };
  }

  // The level at which each concept appears in a paper: 3 in the title, 1 in
  // the abstract. A paper in a theme the concept points to (the theme of its
  // synonym group, or a theme whose label has the word) gets 0.5 without the
  // words: enough to lift it, never enough to count as a match ("drone" is
  // not every paper on emerging technology, nor "warfare" every paper on the
  // transformations of warfare).
  function levels(p, cs, themeLabels) {
    return cs.map(function (c) {
      if (c.patterns.some(function (re) { return re.test(p.title); })) return 3;
      if (p.abstract && c.patterns.some(function (re) { return re.test(p.abstract); })) return 1;
      if (c.theme && p.themes.indexOf(c.theme) >= 0) return 0.5;
      if (themeLabels && p.themes.some(function (k) {
        return themeLabels[k] && c.patterns.some(function (re) { return re.test(themeLabels[k]); });
      })) return 0.5;
      return 0;
    });
  }

  // Search. opts: { expand, matcher, themeLabels (key -> normalised label),
  // filter(paperRaw) -> bool, newest (latest year in the corpus) }.
  // Returns { concepts, partial, authors: [{ i, score, papers: [raw...] }] }.
  function search(prepared, query, opts) {
    opts = opts || {};
    var cs = concepts(query, opts.expand, opts.matcher);
    if (!cs.length) return { concepts: cs, partial: false, authors: [] };
    var rows = [];
    var df = cs.map(function () { return 0; });
    prepared.papers.forEach(function (p) {
      if (opts.filter && !opts.filter(p.raw)) return;
      var lv = levels(p, cs, opts.themeLabels);
      lv.forEach(function (l, k) { if (l >= 1) df[k] += 1; });
      if (lv.some(function (l) { return l >= 1; })) rows.push({ p: p, lv: lv });
    });
    var N = prepared.papers.length;
    var idf = df.map(function (n) { return Math.log(1 + N / Math.max(1, n)); });
    var scored = rows.map(function (r) {
      var total = 0;
      var hits = 0;
      r.lv.forEach(function (l, k) { if (l >= 1) hits += 1; total += l * idf[k]; });
      return { p: r.p, s: { total: total, hits: hits } };
    });
    var full = scored.filter(function (x) { return x.s.hits === cs.length; });
    var partial = !full.length && cs.length > 1;
    var pool = full.length ? full : partial ? scored : [];
    // Few papers with every concept: papers with some of them follow, at a
    // fraction of their score, so they rank below every full match.
    if (full.length && full.length < FEW && cs.length > 1) {
      var floor = Math.min.apply(null, full.map(function (x) { return x.s.total; }));
      var rest = scored.filter(function (x) { return x.s.hits < cs.length; });
      var top = Math.max.apply(null, rest.map(function (x) { return x.s.total; }).concat([1e-9]));
      // Scaled so the best partial paper sits at a third of the weakest full one.
      var scale = floor / 3 / top;
      rest.forEach(function (x) {
        pool.push({ p: x.p, s: { total: x.s.total * scale, hits: x.s.hits } });
      });
    }
    var newest = opts.newest || 2026;
    var byAuthor = {};
    pool.forEach(function (x) {
      var w = x.s.total * (1 + 0.04 * Math.max(0, x.p.year - (newest - 10)));
      x.p.raw[7].forEach(function (ai) {
        var a = byAuthor[ai] || (byAuthor[ai] = { i: ai, score: 0, papers: [] });
        a.papers.push({ raw: x.p.raw, w: w });
      });
    });
    var list = Object.keys(byAuthor).map(function (k) {
      var a = byAuthor[k];
      a.papers.sort(function (m, n) { return n.w - m.w || n.raw[3] - m.raw[3]; });
      a.score = a.papers.reduce(function (sum, m, j) { return sum + (j ? m.w / 3 : m.w); }, 0);
      a.papers = a.papers.map(function (m) { return m.raw; });
      return a;
    });
    list.sort(function (a, b) {
      return b.score - a.score || prepared.authors[a.i][0].localeCompare(prepared.authors[b.i][0]);
    });
    return { concepts: cs, partial: partial, authors: list };
  }

  var api = { normalise: normalise, concepts: concepts, prepare: prepare, search: search };

  if (typeof document === "undefined") return api;

  // ── Browser ─────────────────────────────────────────────────────────────
  function init() {
    var box = document.querySelector("[data-topic-search]");
    var input = document.querySelector("[data-topic-input]");
    if (!box || !input || input.dataset.ready) return;
    input.dataset.ready = "1";
    var field = document.querySelector("[data-topic-field]");
    if (field) field.hidden = false;
    var list = document.querySelector("[data-speaker-list]");
    var az = document.querySelector(".speaker-az");
    var status = document.querySelector("[data-speaker-status]");
    var note = list && list.nextElementSibling;
    var themeSel = document.querySelector("[data-speaker-theme]");
    var eventSel = document.querySelector("[data-speaker-event]");
    var out = box.querySelector("[data-topic-status]");
    var ol = box.querySelector("[data-topic-list]");
    var d = box.dataset;
    var MAX = 40;
    var loading = null;
    var data = null;
    var timer = null;

    function load() {
      if (loading) return loading;
      var expandP = window.EissSearchExpand ? Promise.resolve() : new Promise(function (res) {
        var s = document.createElement("script");
        s.src = d.expandSrc;
        s.onload = res;
        s.onerror = res; // synonyms are a bonus, never a blocker
        document.head.appendChild(s);
      });
      loading = Promise.all([
        fetch(d.index).then(function (r) { if (!r.ok) throw new Error(r.status); return r.json(); }),
        fetch(d.vocab).then(function (r) { return r.ok ? r.json() : null; }).catch(function () { return null; }),
        expandP,
      ]).then(function (res) {
        var vocab = res[1];
        var themeLabels = {};
        Object.keys((vocab && vocab.themes) || {}).forEach(function (k) {
          themeLabels[k] = normalise(Object.values(vocab.themes[k].label || {}).join(" | "));
        });
        var newest = 0;
        res[0].papers.forEach(function (p) { if (p[3] > newest) newest = p[3]; });
        data = {
          prepared: prepare(res[0]),
          matcher: window.EissSearchExpand && vocab ? window.EissSearchExpand.buildMatcher(vocab) : null,
          themeLabels: themeLabels,
          newest: newest,
        };
        return data;
      });
      return loading;
    }

    function setActive(on) {
      box.hidden = !on;
      if (list) list.hidden = on;
      if (az) az.hidden = on;
      if (status) status.hidden = on;
      if (note) note.hidden = on;
    }

    function syncUrl(q) {
      try {
        var u = new URL(window.location.href);
        if (q) u.searchParams.set("topic", q);
        else u.searchParams.delete("topic");
        history.replaceState(history.state, "", u);
      } catch (e) { /* no-op */ }
    }

    function el(tag, cls, text) {
      var n = document.createElement(tag);
      if (cls) n.className = cls;
      if (text != null) n.textContent = text;
      return n;
    }

    function render(res, q) {
      ol.textContent = "";
      var authors = data.prepared.authors;
      var n = res.authors.length;
      var msg = !res.concepts.length ? d.msgShort
        : !n ? d.msgNone
        : res.partial ? d.msgPartial
        : n === 1 ? d.msgOne : d.msgMany;
      out.textContent = msg.replace("{n}", n).replace("{q}", q);
      res.authors.slice(0, MAX).forEach(function (a) {
        var info = authors[a.i];
        var li = el("li", "topic-item");
        var head = el("p", "topic-name");
        var link = el("a", null, info[0]);
        link.href = info[2];
        link.lang = "en";
        head.appendChild(link);
        if (info[1]) { var aff = el("span", "topic-aff", info[1]); aff.lang = "en"; head.appendChild(document.createTextNode(" ")); head.appendChild(aff); }
        li.appendChild(head);
        var ul = el("ul", "topic-papers");
        ul.setAttribute("role", "list");
        a.papers.slice(0, 3).forEach(function (p) {
          var pli = el("li");
          var t;
          if (p[6]) { t = el("a", "topic-paper-title", p[0]); t.href = p[6]; }
          else t = el("span", "topic-paper-title", p[0]);
          t.lang = "en";
          var ev = el("span", "topic-paper-event", p[4]);
          ev.lang = "en";
          pli.appendChild(t);
          pli.appendChild(document.createTextNode(" "));
          pli.appendChild(ev);
          ul.appendChild(pli);
        });
        li.appendChild(ul);
        if (a.papers.length > 3) li.appendChild(el("p", "topic-more", d.msgMore.replace("{n}", a.papers.length - 3)));
        if (info[3]) {
          var ns = el("p", "topic-more");
          var nl = el("a", null, d.msgNetsec);
          nl.href = info[3];
          ns.appendChild(nl);
          li.appendChild(ns);
        }
        ol.appendChild(li);
      });
      if (n > MAX) ol.appendChild(el("li", "topic-more", d.msgCapped.replace("{n}", MAX)));
    }

    function run() {
      var q = input.value.trim();
      syncUrl(q);
      if (!q) { setActive(false); return; }
      setActive(true);
      if (!data) out.textContent = d.msgLoading;
      load().then(function () {
        if (input.value.trim() !== q) return;
        var theme = themeSel ? themeSel.value : "";
        var event = eventSel ? eventSel.value : "";
        var res = search(data.prepared, q, {
          expand: window.EissSearchExpand,
          matcher: data.matcher,
          themeLabels: data.themeLabels,
          newest: data.newest,
          filter: theme || event ? function (p) {
            return (!theme || p[2].indexOf(theme) >= 0) && (!event || p[5] === event);
          } : null,
        });
        render(res, q);
      }).catch(function () {
        out.textContent = d.msgError;
      });
    }

    input.addEventListener("input", function () {
      clearTimeout(timer);
      timer = setTimeout(run, 250);
    });
    input.addEventListener("keydown", function (e) {
      if (e.key === "Enter") { clearTimeout(timer); run(); }
    });
    [themeSel, eventSel].forEach(function (s) {
      if (s) s.addEventListener("change", function () { if (input.value.trim()) run(); });
    });
    var clear = document.querySelector("[data-speaker-clear]");
    if (clear) clear.addEventListener("click", function () { input.value = ""; run(); });

    var q0 = new URL(window.location.href).searchParams.get("topic");
    if (q0) { input.value = q0; run(); }
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init);
  else init();
  return api;
});
