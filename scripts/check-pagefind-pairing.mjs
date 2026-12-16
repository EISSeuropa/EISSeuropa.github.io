#!/usr/bin/env node
// Do eiss-europa.com and netsec-cost.eu publish their search indexes with the
// same Pagefind version? (#2480)
//
// Each site's search box merges the other's index only when the two
// pagefind-entry.json files report the same version, since indexes from
// different Pagefind versions may not read each other. A Dependabot bump that
// lands on one site and not the other silently drops the sister site's
// results from both search boxes. This check turns that into a failed run of
// link-check.yml, which failure-alarm.yml sends to admin@eiss-europa.com.
//
// Run on the weekly schedule only: it reads the two live sites, so a pull
// request bumping Pagefind on one side does not fail for the other side.
// Fix: merge the pending Pagefind bump on the site that is behind.
const SITES = ["https://eiss-europa.com/", "https://netsec-cost.eu/"];

async function versionOf(site) {
  const res = await fetch(`${site}pagefind/pagefind-entry.json`, { headers: { "cache-control": "no-cache" } });
  if (!res.ok) throw new Error(`${site}pagefind/pagefind-entry.json answered ${res.status}`);
  const entry = await res.json();
  if (!entry.version) throw new Error(`${site}pagefind/pagefind-entry.json has no version`);
  return entry.version;
}

try {
  const versions = await Promise.all(SITES.map(versionOf));
  SITES.forEach((s, i) => console.log(`${s}: Pagefind ${versions[i]}`));
  if (versions[0] !== versions[1]) {
    console.error(
      `::error::The two sites publish their search indexes with different Pagefind versions (${versions.join(" and ")}). ` +
        "Neither search box shows the other site's results until they match. Merge the pending Pagefind update on the site that is behind."
    );
    process.exit(1);
  }
  console.log("Pagefind versions match: each search box merges the other site's index.");
} catch (err) {
  console.error(`::error::${err.message}`);
  process.exit(1);
}
