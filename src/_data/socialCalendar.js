// The Social media tab of /internal.html (#2392): the publication calendar of
// the 2027 campaigns (#EISS10 and ESSC 2027, docs/social-campaigns.md), the
// news items with a scheduled post, each post's status and material, and what
// is left to do. Read at build time from four files, with no network call:
//
//   src/data/social-plan.json   every planned campaign post and each
//                                campaign's open items, written by
//                                make-campaign-posts.py --plan-json and
//                                refreshed by social-queue.yml each month
//   data/campaign-posts.json    the approved months (merged queue PRs)
//   data/social-posted.json     the ledger of what social-post.py posted
//   src/_data/news.json         news items, posted when their date comes
//
// A post's status: posted (in the ledger), missed (approved, its date passed,
// not in the ledger), approved (merged, waiting for its date), planned (in
// the plan only, its month not yet approved). The Drive folders hold the
// cards and captions for the team. They open only for those with access,
// like the other Google links on the page.

const fs = require("fs");
const path = require("path");

const ROOT = path.join(__dirname, "..", "..");
const REPO = "https://github.com/EISSeuropa/EISSeuropa.github.io";
const read = (p, fallback) => {
  try {
    return JSON.parse(fs.readFileSync(path.join(ROOT, p), "utf8"));
  } catch (e) {
    return fallback;
  }
};

// Drive folders and captions docs, by campaign (Communications in the EISS
// Team shared drive). #EISS10 material is filed by quarter.
const DRIVE = "https://drive.google.com/drive/folders/";
const DOC = "https://docs.google.com/document/d/";
const MATERIAL = {
  essc2027: {
    folder: DRIVE + "17tV5D3iwN4gnoj8NaWfuuuoBaAg1D4mB",
    docs: [{ months: ["2027-01"], url: DOC + "14j0ETbunJZBm2ACe_jhkpsS-sOMmRJbUl_QNHe7j5pk/edit" }],
  },
  eiss10: {
    folder: DRIVE + "1At0FY4u98STjnRx3rJAET0fRLg125Pys",
    quarters: { 1: DRIVE + "1xFLhEOMw71cq9ood8yHta0ap2lwofeUm" },
    docs: [{ months: ["2027-01", "2027-02", "2027-03"], url: DOC + "1rEwjcdXyT2hm6cU-U_zpdLnRXxHt7fvrkakk4lUZyXk/edit" }],
  },
};

// A card's GitHub link only where it resolves: on a build of master (deploy,
// schedule), whose checkout holds the card. A pull request build, such as a
// month's queue PR, adds cards that master does not have yet, and the link
// check would report each link as broken. Its rows keep the Drive link.
function cardOnMaster(image) {
  if (process.env.GITHUB_EVENT_NAME === "pull_request") return false;
  return fs.existsSync(path.join(ROOT, image));
}

// The queue PR for a month opens on the 15th of the month before (07:00 UTC).
function queueOpens(month) {
  const [y, m] = month.split("-").map(Number);
  const d = new Date(Date.UTC(y, m - 2, 15));
  return d.toISOString().slice(0, 10);
}

// The anchor slug of a news item, as social-post.py and news.js build it.
function slugify(s) {
  const out = String(s || "")
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
  return out.slice(0, 80) || "item";
}

function folderFor(campaign, date) {
  const m = MATERIAL[campaign];
  if (!m) return null;
  const q = Math.ceil(Number(date.slice(5, 7)) / 3);
  return (m.quarters && m.quarters[q]) || m.folder;
}

function docFor(campaign, date) {
  const m = MATERIAL[campaign];
  const hit = m && (m.docs || []).find((d) => d.months.includes(date.slice(0, 7)));
  return hit ? hit.url : null;
}

module.exports = function () {
  const today = new Date().toISOString().slice(0, 10);
  const plan = read("src/data/social-plan.json", { campaigns: [] });
  const approved = read("data/campaign-posts.json", []);
  const ledger = read("data/social-posted.json", { posted: [] }).posted || [];
  const news = read("src/_data/news.json", []);

  const posted = (key) => ledger.some((k) => k === key || k.startsWith(key + "#"));
  const names = Object.fromEntries(plan.campaigns.map((c) => [c.id, { name: c.name, tag: c.tag }]));
  const approvedBy = new Map(approved.map((e) => [`${e.campaign || "eiss10"}::${e.date}::${e.slug}`, e]));

  // Campaign posts: the plan, plus any approved entry the plan no longer has.
  const posts = [];
  const seen = new Set();
  for (const c of plan.campaigns) {
    for (const p of c.posts) {
      const key = `${c.id}::${p.date}::${p.slug}`;
      seen.add(key);
      posts.push({ ...p, campaign: c.id, key, entry: approvedBy.get(key) || null });
    }
  }
  for (const [key, e] of approvedBy) {
    if (!seen.has(key)) posts.push({ date: e.date, kind: e.kind, slug: e.slug, title: e.title, campaign: e.campaign || "eiss10", key, entry: e });
  }
  for (const p of posts) {
    const done = posted(`campaign::${p.date}::${p.slug}`);
    p.status = done ? "posted" : p.entry ? (p.date < today ? "missed" : "approved") : "planned";
    p.card = p.entry && p.entry.image && cardOnMaster(p.entry.image) ? `${REPO}/blob/master/${p.entry.image}` : null;
    p.folder = folderFor(p.campaign, p.date);
    p.doc = docFor(p.campaign, p.date);
    p.source = names[p.campaign] ? names[p.campaign].name : p.campaign;
    p.reshare = p.entry && p.entry.reshare ? p.entry.reshare : [];
    delete p.entry;
  }

  // News items from 30 days back, and those dated later, which post on their day.
  const from = new Date(Date.parse(today) - 30 * 864e5).toISOString().slice(0, 10);
  for (const it of Array.isArray(news) ? news : []) {
    if (!it.date || !it.title || it.date < from) continue;
    const skip = it.social === "skip" || (it.social && it.social.skip);
    if (skip) continue;
    const done = posted(`news::${it.date}::${slugify(it.title)}`);
    posts.push({
      date: it.date, kind: "news", slug: slugify(it.title), title: it.title, campaign: "news", source: "News",
      status: done ? "posted" : it.date < today ? "missed" : "approved",
      card: null, folder: null, doc: null, reshare: [], link: it.url || `/news.html#news-${slugify(it.title)}`,
    });
  }
  posts.sort((a, b) => a.date.localeCompare(b.date) || a.campaign.localeCompare(b.campaign));

  // Months, from the month 30 days back to the last planned post.
  const months = [];
  for (const p of posts) {
    if (p.date < from) continue;
    const id = p.date.slice(0, 7);
    let m = months.find((x) => x.id === id);
    if (!m) months.push((m = { id, posts: [] }));
    m.posts.push(p);
  }
  for (const m of months) {
    const planned = m.posts.filter((p) => p.status === "planned");
    const opens = queueOpens(m.id);
    m.queueOpens = opens;
    m.current = m.id === today.slice(0, 7);
    m.past = m.id < today.slice(0, 7);
    // A queue state only for a month to come with campaign posts in it.
    const campaignPosts = m.posts.some((p) => p.campaign !== "news");
    m.state = m.past || !campaignPosts ? null : planned.length === 0 ? "approved" : today >= opens ? "waiting" : "upcoming";
    m.firstPlanned = planned.length ? planned[0].date : null;
  }

  // What is left to do, earliest first. `late` turns the item orange and
  // gives the tab its dot.
  const soon = new Date(Date.parse(today) + 7 * 864e5).toISOString().slice(0, 10);
  const todos = [];
  for (const p of posts.filter((x) => x.status === "missed")) {
    todos.push({ key: p.campaign === "news" ? "missed-news" : "missed", date: p.date, title: p.title, late: true });
  }
  for (const m of months.filter((x) => x.state === "waiting")) {
    todos.push({ key: "approve", date: m.firstPlanned, month: m.id, late: m.firstPlanned <= soon, link: `${REPO}/pulls?q=is%3Apr+is%3Aopen+%22Social+queue%3A+${m.id}%22` });
  }
  const next = months.find((x) => x.state === "upcoming");
  if (next) todos.push({ key: "queue", date: next.queueOpens, month: next.id, late: false });
  for (const c of plan.campaigns) {
    for (const t of c.todos || []) todos.push({ ...t, campaign: c.id, late: false });
  }
  todos.sort((a, b) => (a.date || "9999").localeCompare(b.date || "9999"));

  const year = posts.filter((p) => p.campaign !== "news");
  const count = (s) => year.filter((p) => p.status === s).length;
  const upcoming = posts.find((p) => p.date >= today && p.status !== "posted");

  return {
    today,
    campaigns: plan.campaigns.map((c) => ({ id: c.id, name: c.name, tag: c.tag, tracker: c.tracker, reshare: c.reshare, count: c.posts.length, folder: MATERIAL[c.id] ? MATERIAL[c.id].folder : null, docs: MATERIAL[c.id] ? MATERIAL[c.id].docs : [] })),
    counts: { planned: count("planned"), approved: count("approved"), posted: count("posted"), missed: count("missed") },
    next: upcoming || null,
    months,
    todos,
    attention: todos.some((t) => t.late),
    links: {
      guide: `${REPO}/blob/master/docs/social-campaigns.md`,
      queue: `${REPO}/actions/workflows/social-queue.yml`,
      check: `${REPO}/actions/workflows/check-social-credentials.yml`,
      composer: `${REPO}/issues/new?template=news.yml`,
    },
  };
};
