// The "EISS at ten" blocks on /initiative (EN, FR, DE), taken from the A4
// poster (src/assets/files/EISS-at-10-poster-A4.pdf, v2.1). Rendered by
// src/_includes/about-impact.njk. The Anthology paper count is not here:
// the include reads it from paperIndex so it follows the corpus.
//
// Figures on the poster that are not yet confirmed elsewhere on the site
// (the Global Risks respondent count, the NetSec COST budget) are left out
// until they are. Add them to `value` when they are.
//
// FR and DE strings are machine translations (CLAUDE.md §1).

const NETSEC = "https://netsec-cost.eu/";

module.exports = {
  posterHref: "/assets/files/EISS-at-10-poster-A4.pdf",
  photo: {
    base: "/assets/images/2025/eiss2025-P1075099",
    width: 1500,
    height: 1126,
  },

  // Impact columns. `paperCount: true` puts the Anthology count in front of
  // the label.
  policy: [
    { icon: "file-text", href: "/GlobalRisks.html", key: "globalRisks" },
    { icon: "shield", href: "/coercion.html", key: "coercion" },
    { icon: "users", href: "https://netsec-cost.eu/policy-workshop-2027.html", external: true, key: "workshops" },
  ],
  scientific: [
    { icon: "book-open", href: "/anthology.html", key: "anthology", paperCount: true },
    { icon: "award", href: "/prizes.html", key: "prize" },
    { icon: "globe", href: NETSEC, external: true, key: "cost" },
  ],

  // Timeline, in order. `when` is shown as written.
  milestones: [
    { when: { en: "2017", fr: "2017", de: "2017" }, icon: "users", href: "/2017.html", key: "m2017" },
    { when: { en: "2019", fr: "2019", de: "2019" }, icon: "shield", href: "/JPW2019.html", key: "m2019" },
    { when: { en: "2021", fr: "2021", de: "2021" }, icon: "award", href: "#founded-to-do", key: "m2021" },
    { when: { en: "2023", fr: "2023", de: "2023" }, icon: "globe", href: "/Ukraine.html", key: "m2023" },
    { when: { en: "Jan 2025", fr: "janv. 2025", de: "Jan. 2025" }, icon: "file-text", href: "/GlobalRisks.html", key: "m2025a" },
    { when: { en: "May 2025", fr: "mai 2025", de: "Mai 2025" }, icon: "git-branch", href: NETSEC, external: true, key: "m2025b" },
    { when: { en: "2026", fr: "2026", de: "2026" }, icon: "book-open", href: "/anthology.html", key: "m2026" },
    { when: { en: "2027", fr: "2027", de: "2027" }, icon: "map-pin", href: "/2027.html", key: "m2027" },
  ],

  t: {
    en: {
      badge: "10 years",
      badgeYears: "2017–2027",
      photoCaption: "ESSC 2025, University of Macedonia, Thessaloniki",
      impactHeading: "Ten years of EISS",
      policyHeading: "Policy impact",
      scientificHeading: "Scientific impact",
      items: {
        globalRisks: { title: "Global Risks to the EU", text: "EISS is a partner in this yearly expert survey, led by the EUI's Robert Schuman Centre with the EUISS and TEPSA, since 2025." },
        coercion: { title: "Coercive Statecraft", text: "A yearly symposium on the conditions for effective coercion, in cooperation with the EUI's Robert Schuman Centre." },
        workshops: { title: "Policy workshops", text: "NetSec brings researchers and policymakers together. Next: Seville, 28–29 April 2027." },
        anthology: { title: "papers", text: "in the European Security Studies Anthology." },
        prize: { title: "European Security Studies Prize", text: "For the best early-career paper, with the Journal of Strategic Studies." },
        cost: { title: "EU COST funding (2025–2029)", text: "For the NetSec network, over four years." },
      },
      purposeHeading: "Our purpose",
      quote: "EISS aims to overcome this fragmentation by federating and consolidating a truly Europe-wide field of security studies.",
      quoteSource: "Hugo Meijer et al., Annuaire français de relations internationales, 2017",
      milestonesHeading: "Milestones",
      milestones: {
        m2017: "First conference, Paris",
        m2019: "First NATO policy workshop",
        m2021: "Independent association",
        m2023: "Ukraine war conference",
        m2025a: "Global Risks to the EU survey",
        m2025b: "NetSec COST Action approved",
        m2026: "Anthology launched",
        m2027: "Ten years: ESSC Belgrade",
      },
      posterLink: "Download the A4 poster (PDF, 1 MB)",
      newTab: "opens in a new tab",
    },
    fr: {
      badge: "10 ans",
      badgeYears: "2017–2027",
      photoCaption: "ESSC 2025, Université de Macédoine, Thessalonique",
      impactHeading: "Dix ans d'EISS",
      policyHeading: "Impact sur les politiques publiques",
      scientificHeading: "Impact scientifique",
      items: {
        globalRisks: { title: "Global Risks to the EU", text: "EISS est partenaire de cette enquête annuelle auprès d'experts, menée par le Centre Robert Schuman de l'IUE avec l'EUISS et la TEPSA, depuis 2025." },
        coercion: { title: "Coercive Statecraft", text: "Un symposium annuel sur les conditions d'une coercition efficace, en coopération avec le Centre Robert Schuman de l'IUE." },
        workshops: { title: "Ateliers de politique publique", text: "NetSec réunit chercheurs et décideurs publics. Prochain atelier : Séville, 28–29 avril 2027." },
        anthology: { title: "communications", text: "dans l'Anthologie des études de sécurité européennes." },
        prize: { title: "European Security Studies Prize", text: "Pour le meilleur article d'un chercheur en début de carrière, avec le Journal of Strategic Studies." },
        cost: { title: "Financement européen COST (2025–2029)", text: "Pour le réseau NetSec, sur quatre ans." },
      },
      purposeHeading: "Notre raison d'être",
      quote: "EISS aims to overcome this fragmentation by federating and consolidating a truly Europe-wide field of security studies.",
      quoteSource: "Hugo Meijer et al., Annuaire français de relations internationales, 2017",
      milestonesHeading: "Grandes étapes",
      milestones: {
        m2017: "Première conférence, Paris",
        m2019: "Premier atelier de politique publique avec l'OTAN",
        m2021: "Association indépendante",
        m2023: "Conférence sur la guerre en Ukraine",
        m2025a: "Enquête Global Risks to the EU",
        m2025b: "Action COST NetSec approuvée",
        m2026: "Lancement de l'Anthologie",
        m2027: "Dix ans : ESSC Belgrade",
      },
      posterLink: "Télécharger l'affiche A4 (PDF, 1 Mo)",
      newTab: "s'ouvre dans un nouvel onglet",
    },
    de: {
      badge: "10 Jahre",
      badgeYears: "2017–2027",
      photoCaption: "ESSC 2025, Universität Makedonien, Thessaloniki",
      impactHeading: "Zehn Jahre EISS",
      policyHeading: "Wirkung in der Politik",
      scientificHeading: "Wissenschaftliche Wirkung",
      items: {
        globalRisks: { title: "Global Risks to the EU", text: "EISS ist Partner dieser jährlichen Expertenbefragung, geleitet vom Robert Schuman Centre des EUI mit dem EUISS und der TEPSA, seit 2025." },
        coercion: { title: "Coercive Statecraft", text: "Ein jährliches Symposium zu den Bedingungen wirksamer Zwangsmaßnahmen, in Zusammenarbeit mit dem Robert Schuman Centre des EUI." },
        workshops: { title: "Policy-Workshops", text: "NetSec bringt Forschende und Entscheidungsträger zusammen. Nächster Workshop: Sevilla, 28.–29. April 2027." },
        anthology: { title: "Beiträge", text: "in der Anthologie der europäischen Sicherheitsstudien." },
        prize: { title: "European Security Studies Prize", text: "Für den besten Beitrag von Nachwuchsforschenden, mit dem Journal of Strategic Studies." },
        cost: { title: "EU-Förderung durch COST (2025–2029)", text: "Für das NetSec-Netzwerk, über vier Jahre." },
      },
      purposeHeading: "Unser Ziel",
      quote: "EISS aims to overcome this fragmentation by federating and consolidating a truly Europe-wide field of security studies.",
      quoteSource: "Hugo Meijer et al., Annuaire français de relations internationales, 2017",
      milestonesHeading: "Meilensteine",
      milestones: {
        m2017: "Erste Konferenz, Paris",
        m2019: "Erster NATO-Policy-Workshop",
        m2021: "Unabhängiger Verein",
        m2023: "Konferenz zum Krieg in der Ukraine",
        m2025a: "Umfrage Global Risks to the EU",
        m2025b: "COST-Aktion NetSec bewilligt",
        m2026: "Start der Anthologie",
        m2027: "Zehn Jahre: ESSC Belgrad",
      },
      posterLink: "A4-Poster herunterladen (PDF, 1 MB)",
      newTab: "öffnet in einem neuen Tab",
    },
  },
};
