// Lightweight data file for NetSec headline stats displayed on
// /initiative. Source of truth: https://netsec-cost.eu/ — bump these
// numbers when the Management Committee composition changes (typically
// at COST Action review milestones). Keep as a single small file
// rather than scraping the NetSec site, which would add a network
// dependency to the build.
//
// `partnerInstitutions` is the count of formal partner institutions
// stated at Action launch (the "twelve partner institutions" line in
// the page prose). `managementCommittee.members` and `.countries` are
// the live MC headcount + the number of distinct represented
// countries — these grow over the Action's lifetime as more countries
// nominate MC representatives.

module.exports = {
  partnerInstitutions: 12,
  managementCommittee: {
    members: 50,
    countries: 31,
  },
  // Display-only; reminds future maintainers the numbers above are a
  // snapshot, not an automated count.
  asOfDate: "2026-12-01",

  // NetSec's leadership, as listed on netsec-cost.eu/about.html (bump
  // with the stats above). boardSorted.js joins each `name` to its
  // board.json or support entry by an accent- and apostrophe-folded
  // first+last key. People with no EISS entry count towards the total
  // in the intro line but are not shown in the "EISS people leading
  // NetSec" block on /initiative. A person with two roles is listed once.
  // `group` is "action" (Chair, Vice-Chair, coordinators) or "wg"
  // (Working Group leads and co-leads). Role titles stay in English.
  leadership: [
    { name: "Moritz Weiss", netsecRole: "Action Chair", group: "action" },
    { name: "Marie Robin", netsecRole: "Action Vice-Chair", group: "action" },
    { name: "Eliza Gheorghe", netsecRole: "Grant Awarding Coordinator · WG2 Co-lead", group: "action" },
    { name: "Chiara Libiseller", netsecRole: "Grant Awarding Co-lead", group: "action" },
    { name: "Eugenio Sánchez", netsecRole: "Science Communication Coordinator", group: "action" },
    { name: "Arthur Laudrain", netsecRole: "Science Communication Co-lead", group: "action" },
    { name: "Filip Ejdus", netsecRole: "WG1 Lead", group: "wg" },
    { name: "Nikolaos Tzifakis", netsecRole: "WG1 Co-lead", group: "wg" },
    { name: "John Helferich", netsecRole: "WG2 Lead", group: "wg" },
    { name: "Chiara Ruffa", netsecRole: "WG3 Lead", group: "wg" },
    { name: "Silvia D'Amato", netsecRole: "WG3 Co-lead", group: "wg" },
    { name: "Revecca Pedi", netsecRole: "WG4 Lead", group: "wg" },
  ],
};
