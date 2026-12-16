#!/usr/bin/env python3
"""Nearest papers and NetSec researchers for each Anthology paper page (#2484).

Embeds, at build time and never in the visitor's browser:
  - each paper that has a landing page: its title and abstract;
  - each NetSec Directory member: their research keywords, from
    https://netsec-cost.eu/directory-index.json (the `keywords` field,
    EISSeuropa/netsec.github.io#2395). When the index lists no keywords,
    the script writes nothing and exits 1, so the weekly run fails and
    alerts instead of emptying every paper's NetSec list.

with sentence-transformers/paraphrase-multilingual-MiniLM-L12-v2 (Apache-2.0,
384 dimensions, about 220 MB) through fastembed on ONNX, and writes
src/_data/semanticNeighbours.json: for each paper slug, its nearest papers
and NetSec member slugs with a cosine similarity rounded to two decimals.
No vectors are stored. paperPages.js reads the file. Names and profile
addresses come from src/_data/netsecDirectory.json at build time, so a
member who leaves the Directory drops off the paper pages at the next sync.

The output carries no date, so a rerun on unchanged inputs changes nothing
and semantic-neighbours.yml opens no pull request.

Usage:
  pip install -r scripts/requirements-semantic.txt
  python3 scripts/build-semantic-neighbours.py [--offline-netsec | --directory PATH]

--offline-netsec refreshes the papers only and keeps the NetSec lists
already in the file. --directory PATH reads a local directory-index.json,
to try a NetSec change before it deploys.
FASTEMBED_CACHE_PATH
sets where the model is cached. See docs/semantic-neighbours.md.
"""
from __future__ import annotations

import argparse
import json
import os
import subprocess
import sys
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "src" / "_data" / "semanticNeighbours.json"
MODEL = "sentence-transformers/paraphrase-multilingual-MiniLM-L12-v2"
DIRECTORY_URL = "https://netsec-cost.eu/directory-index.json"

# How many neighbours to keep and the least similarity worth keeping. Set
# from the distribution on the December 2026 corpus and NetSec keywords
# (docs/semantic-neighbours.md):
# below these, pairs share a field and little else.
PAPERS_KEEP = 8
PAPERS_MIN = 0.62
NETSEC_KEEP = 3
NETSEC_MIN = 0.6


def load_papers() -> list[dict]:
    """The papers with a landing page, from the same list paperPages.js uses."""
    script = (
        "const p=require('./src/_data/paperIndex.js');"
        "const rows=(p.papers||[]).filter(x=>x.hasPage&&x.slug)"
        ".map(x=>({slug:x.slug,title:x.title||'',abstract:x.abstract||''}));"
        "process.stdout.write(JSON.stringify(rows));"
    )
    out = subprocess.run(["node", "-e", script], cwd=ROOT, check=True, capture_output=True, text=True)
    return json.loads(out.stdout)


def load_members(path: str | None = None) -> list[dict]:
    if path:
        data = json.loads(Path(path).read_text(encoding="utf-8"))
    else:
        req = urllib.request.Request(DIRECTORY_URL, headers={"User-Agent": "eiss-semantic-neighbours"})
        with urllib.request.urlopen(req, timeout=30) as res:
            data = json.load(res)
    members = []
    for m in data.get("members", []):
        keywords = [k for k in (m.get("keywords") or []) if isinstance(k, str) and k.strip()]
        if m.get("slug") and keywords:
            members.append({"slug": m["slug"], "keywords": keywords})
    return members


def embed(model, texts: list[str]):
    import numpy as np

    vectors = np.array(list(model.embed(texts, batch_size=32)), dtype="float32")
    norms = np.linalg.norm(vectors, axis=1, keepdims=True)
    norms[norms == 0] = 1.0
    return vectors / norms


def nearest(sims, keys: list[str], keep: int, floor: float, skip: int | None = None) -> list[list]:
    import numpy as np

    order = np.argsort(-sims)
    out = []
    for j in order:
        if skip is not None and j == skip:
            continue
        score = round(float(sims[j]), 2)
        if score < floor or len(out) >= keep:
            break
        out.append([keys[j], score])
    return out


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__.split("\n")[0])
    parser.add_argument("--offline-netsec", action="store_true", help="refresh the papers only, keep the current NetSec lists")
    parser.add_argument("--directory", metavar="PATH", help="read a local directory-index.json in place of netsec-cost.eu")
    args = parser.parse_args()

    from fastembed import TextEmbedding

    papers = load_papers()
    model = TextEmbedding(MODEL, cache_dir=os.environ.get("FASTEMBED_CACHE_PATH"))
    paper_vecs = embed(model, [f"{p['title']}. {p['abstract']}".strip() for p in papers])
    slugs = [p["slug"] for p in papers]
    paper_sims = paper_vecs @ paper_vecs.T

    out_papers = {}
    for i, slug in enumerate(slugs):
        near = nearest(paper_sims[i], slugs, PAPERS_KEEP, PAPERS_MIN, skip=i)
        if near:
            out_papers[slug] = near

    out_netsec = {}
    members = []
    if args.offline_netsec:
        # Papers only: the NetSec lists already in the file stay as they are.
        if OUT.exists():
            out_netsec = json.loads(OUT.read_text(encoding="utf-8")).get("netsec", {})
        print("NetSec part kept from the current file (--offline-netsec).")
    else:
        members = load_members(args.directory)
        if not members:
            # Writing the file now would empty every paper's NetSec list in
            # the next data PR. Fail, so failure-alarm.yml alerts admin@.
            print(f"::error::{args.directory or DIRECTORY_URL} lists no member keywords. "
                  "Nothing written. Run with --offline-netsec to refresh the papers alone.")
            return 1
    if members:
        member_vecs = embed(model, ["Research interests: " + ", ".join(m["keywords"]) for m in members])
        member_slugs = [m["slug"] for m in members]
        cross = paper_vecs @ member_vecs.T
        for i, slug in enumerate(slugs):
            near = nearest(cross[i], member_slugs, NETSEC_KEEP, NETSEC_MIN)
            if near:
                out_netsec[slug] = near

    result = {
        "_documentation": (
            "Generated by scripts/build-semantic-neighbours.py (#2484). Do not edit. For each Anthology "
            "paper slug: `papers`, its nearest papers by text similarity of title and abstract, and "
            "`netsec`, the NetSec Directory members whose research keywords are closest, each as "
            "[slug, cosine similarity]. Read by src/_data/paperPages.js. See docs/semantic-neighbours.md."
        ),
        "model": MODEL,
        "thresholds": {"papers": PAPERS_MIN, "netsec": NETSEC_MIN},
        "papers": out_papers,
        "netsec": out_netsec,
    }
    OUT.write_text(json.dumps(result, ensure_ascii=False, indent=1, sort_keys=False) + "\n", encoding="utf-8")
    print(
        f"{len(papers)} papers, {len(members)} NetSec members: "
        f"{len(out_papers)} papers with similar papers, {len(out_netsec)} with NetSec researchers. "
        f"Wrote {OUT.relative_to(ROOT)}."
    )
    return 0


if __name__ == "__main__":
    sys.exit(main())
