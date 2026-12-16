# Semantic neighbours on paper pages

How the Anthology paper pages find related papers and NetSec researchers
by text similarity (#2484).

## What it does

`scripts/build-semantic-neighbours.py` embeds two sets of texts with
[`sentence-transformers/paraphrase-multilingual-MiniLM-L12-v2`](https://huggingface.co/sentence-transformers/paraphrase-multilingual-MiniLM-L12-v2)
(Apache-2.0, 384 dimensions, about 220 MB), run on ONNX by
[fastembed](https://github.com/qdrant/fastembed):

- each paper that has a landing page: its title and abstract, from the
  same list `paperPages.js` uses.
- each NetSec Directory member: their research keywords, from the
  `keywords` field of <https://netsec-cost.eu/directory-index.json>
  (netsec.github.io#2395).

It compares them by cosine similarity and writes
`src/_data/semanticNeighbours.json`:

- `papers`: for each paper slug, up to 8 papers at 0.62 or more.
- `netsec`: for each paper slug, up to 3 NetSec member slugs at 0.6 or more.

The file holds slugs and scores only, no vectors and no names, and no date,
so a rerun on unchanged inputs leaves it unchanged. The work happens at
build time. Nothing runs in the visitor's browser.

## Where it shows

- "Related in the Anthology" (`paperPages.js`, `paperAdjacency.js`): the
  similarity adds `(cosine - 0.55) × 10` to the author, panel and theme
  score, so 0.62 adds 0.7 and 0.85 adds 3. A shared theme is 2, a shared
  panel 3 and a shared author 5. The Atlas edge layer calls
  `neighbours()` without the similarity and is unchanged.
- "NetSec researchers with related interests" (`paper-page-body.njk`, EN,
  FR, DE): up to three members, with name, affiliation and a link to their
  NetSec profile, taken from `src/_data/netsecDirectory.json` at build
  time. A member who leaves the Directory drops off at the next directory
  sync, before the weekly refresh.

## Thresholds

Set on 16 December 2026 from the 315 paper pages and 149 NetSec members
with keywords. The median paper's nearest neighbour scores 0.68. Below
about 0.6, pairs share a broad field and little else (a cyber paper next to
a gender paper). Paper-to-member scores of 0.6 and above name the paper's
subject in the member's keywords. Change `PAPERS_MIN` and `NETSEC_MIN` in
the script, and say why in the PR.

## Refresh

`semantic-neighbours.yml` runs on Tuesdays at 06:23 UTC, after Monday's
NetSec directory sync, and by hand. It caches the model, reruns the
script, and opens a `semantic-neighbours/auto` PR when the file changed,
merged by `scripts/merge-bot-pr.sh` once the required checks pass. A failed
run reaches admin@ through `failure-alarm.yml`. There is no day-to-day
notice.

`fastembed` is pinned exactly in `scripts/requirements-semantic.txt`. A
Dependabot bump reruns the workflow on merge (push trigger), and that PR's
diff shows whether the scores moved.

## Running it by hand

```sh
python3 -m venv .venv && .venv/bin/pip install -r scripts/requirements-semantic.txt
FASTEMBED_CACHE_PATH=.cache/fastembed .venv/bin/python scripts/build-semantic-neighbours.py
```

`--offline-netsec` refreshes the papers only and keeps the NetSec lists
already in the file.
When the NetSec directory index lists no `keywords` (a fetch that works
but a field that has gone), the script writes nothing and exits 1, so
the workflow run fails and `failure-alarm.yml` alerts admin@. NetSec's
`keywords` field (netsec.github.io #2395) must be live before this
workflow first runs on `master`.
