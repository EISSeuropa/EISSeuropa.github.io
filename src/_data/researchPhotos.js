// Conference photos on /research (EN, FR, DE), rendered by
// src/_includes/research-photo.njk. The pictures come from the EISS Team
// shared drive (Photos AC2025, and the ESSC 2026 pictures from Eugenio
// Sanchez) and are the resized copies already used in the /2025 and /2026
// galleries. Each `base` has -480 and -960 variants beside it.
//
// FR and DE strings are machine translations (CLAUDE.md §1).

const ESSC2025 = {
  en: "ESSC 2025, University of Macedonia, Thessaloniki",
  fr: "ESSC 2025, Université de Macédoine, Thessalonique",
  de: "ESSC 2025, Universität Makedonien, Thessaloniki",
};

const ESSC2026 = {
  en: "ESSC 2026, Stockholm University",
  fr: "ESSC 2026, Université de Stockholm",
  de: "ESSC 2026, Universität Stockholm",
};

module.exports = {
  // The mosaic at the top of the conference section: the first photo is
  // the large one.
  conference: [
    {
      base: "/assets/images/2025/eiss2025-P1064942",
      width: 1500,
      height: 1126,
      caption: ESSC2025,
      alt: {
        en: "A full lecture hall during a conference session, with participants at long desks.",
        fr: "Un amphithéâtre plein pendant une session de la conférence, les participants assis à de longues tables.",
        de: "Ein voller Hörsaal während einer Konferenzsitzung, die Teilnehmenden an langen Tischen.",
      },
    },
    {
      base: "/assets/images/2026/essc2026-10",
      width: 1500,
      height: 1089,
      caption: ESSC2026,
      alt: {
        en: "The panel on contemporary and future warfare, seated in front of its title slide.",
        fr: "Le panel sur la guerre contemporaine et future, assis devant sa diapositive de titre.",
        de: "Das Panel zur gegenwärtigen und künftigen Kriegsführung vor seiner Titelfolie.",
      },
    },
    {
      base: "/assets/images/2025/eiss2025-P1075566",
      width: 1500,
      height: 1126,
      caption: ESSC2025,
      alt: {
        en: "A participant points to the findings on a research poster.",
        fr: "Une participante montre les résultats sur un poster de recherche.",
        de: "Eine Teilnehmerin zeigt auf die Ergebnisse eines Forschungsposters.",
      },
    },
  ],

  // Beside the NetSec card: the ESSC 2026 keynote, with the NetSec and
  // Stockholm University logos on screen.
  netsec: {
    base: "/assets/images/2026/essc2026-06",
    width: 1500,
    height: 1127,
    caption: ESSC2026,
    alt: {
      en: "Lieutenant General Ulf Thomas Nilsson delivers the keynote at Stockholm University, under the NetSec and Stockholm University logos.",
      fr: "Le lieutenant-général Ulf Thomas Nilsson prononce le discours d'ouverture à l'Université de Stockholm, sous les logos de NetSec et de l'université.",
      de: "Generalleutnant Ulf Thomas Nilsson hält die Keynote an der Universität Stockholm, unter den Logos von NetSec und der Universität.",
    },
  },
};
