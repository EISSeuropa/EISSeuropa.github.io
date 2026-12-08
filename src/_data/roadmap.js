/**
 * Public roadmap content for /roadmap.html (+ FR + DE).
 *
 * This is the curated, public mirror of docs/roadmap-2026.md and the
 * GitHub milestones. The internal doc is the authoritative planning
 * source; this file is what visitors see. Keep them in step at the
 * §5 release cross-check.
 *
 * Each entry's localised strings (`when`, `title`, `desc`) are
 * hand-translated per CLAUDE.md §1 (no machine translation). FR / DE
 * roadmap pages carry the `status: beta` ribbon accordingly.
 *
 * Card statuses: "shipped" | "in-progress" | "planned" | "deferred",
 * plus "held" for an event card once the conference has taken place.
 * - `version`  — the SemVer tag; drives the GitHub release-notes link
 *                on shipped cards.
 * - `milestone`— set on planned / in-progress cards so the in-flight
 *                progress bar (assets/js/roadmap-progress.js, reading
 *                src/data/roadmap-progress.json) can attach to the
 *                matching GitHub milestone. Dropped on shipped cards.
 * - `event: true` — a non-version calendar marker (e.g. the conference
 *                itself); renders without a version or progress bar.
 *
 * roadmap-progress.js auto-promotes the earliest still-planned version
 * card to "In progress", so we leave the next release as "planned"
 * here rather than hard-coding the in-progress state.
 */

const REPO = "https://github.com/EISSeuropa/EISSeuropa.github.io";
const notes = (v) => `${REPO}/releases/tag/${v}`;

const roadmap = {
  repo: REPO,
  issuesUrl: `${REPO}/issues/new/choose`,
  milestonesUrl: `${REPO}/milestones`,
  releasesUrl: `${REPO}/releases`,
  updated: { en: "8 December 2026", fr: "8 décembre 2026", de: "8. Dezember 2026" },

  quarters: [
    {
      label: { en: "Q2 2026", fr: "T2 2026", de: "Q2 2026" },
      sub: {
        en: "April · May · June",
        fr: "avril · mai · juin",
        de: "April · Mai · Juni",
      },
      entries: [
        {
          status: "shipped",
          version: "v2.22.0",
          notesUrl: notes("v2.22.0"),
          changes: 29,
          when: { en: "24 May 2026 · v2.22.0", fr: "24 mai 2026 · v2.22.0", de: "24. Mai 2026 · v2.22.0" },
          title: {
            en: "Live board pipeline and Initiative refresh",
            fr: "Pipeline du conseil en direct et refonte de l’Initiative",
            de: "Live-Vorstandspipeline und überarbeitete Initiative-Seite",
          },
          desc: {
            en: "The Google Form board pipeline went live, and the People and Initiative pages were rebuilt around their data.",
            fr: "Le pipeline du conseil via formulaire Google est entré en service, et les pages Équipe et Initiative ont été reconstruites autour de leurs données.",
            de: "Die Vorstandspipeline über das Google-Formular ging in Betrieb, und die Seiten Team und Initiative wurden um ihre Daten herum neu aufgebaut.",
          },
        },
        {
          status: "shipped",
          version: "v2.23.0",
          notesUrl: notes("v2.23.0"),
          changes: 48,
          when: { en: "26 May 2026 · v2.23.0", fr: "26 mai 2026 · v2.23.0", de: "26. Mai 2026 · v2.23.0" },
          title: {
            en: "Brand identity and Initiative depth",
            fr: "Identité de marque et approfondissement de l’Initiative",
            de: "Markenidentität und vertiefte Initiative-Seite",
          },
          desc: {
            en: "The EISS brand identity replaced the placeholder mark across the site, and the Initiative page grew into a full founding story.",
            fr: "L’identité de marque de l’EISS a remplacé le logo provisoire sur tout le site, et la page Initiative est devenue un récit fondateur complet.",
            de: "Die EISS-Markenidentität ersetzte das Platzhalterlogo auf der gesamten Website, und die Initiative-Seite wurde zu einer vollständigen Gründungsgeschichte.",
          },
        },
        {
          status: "shipped",
          version: "v2.23.1",
          notesUrl: notes("v2.23.1"),
          changes: 14,
          when: { en: "27 May 2026 · v2.23.1", fr: "27 mai 2026 · v2.23.1", de: "27. Mai 2026 · v2.23.1" },
          title: {
            en: "Archive banner and post-release polish",
            fr: "Bandeau d’archive et finitions post-publication",
            de: "Archiv-Hinweis und Feinschliff nach der Veröffentlichung",
          },
          desc: {
            en: "An archive disclaimer ribbon on past-event pages, a translation-ribbon fix, and post-release housekeeping.",
            fr: "Un bandeau d’avertissement sur les pages d’événements passés, une correction du bandeau de traduction, et divers ajustements.",
            de: "Ein Archiv-Hinweisband auf Seiten vergangener Veranstaltungen, eine Korrektur am Übersetzungsband und Aufräumarbeiten nach der Veröffentlichung.",
          },
        },
        {
          status: "shipped",
          version: "v2.24.0",
          notesUrl: notes("v2.24.0"),
          changes: 32,
          when: { en: "30 May 2026 · v2.24.0", fr: "30 mai 2026 · v2.24.0", de: "30. Mai 2026 · v2.24.0" },
          title: {
            en: "Live programme depth and a print overhaul",
            fr: "Programme en direct enrichi et impression repensée",
            de: "Erweitertes Live-Programm und überarbeiteter Druck",
          },
          desc: {
            en: "The ESSC 2026 programme grid gained co-authors and livestream pills, the printed programme was overhauled, and the conference archive filled out.",
            fr: "La grille du programme de l’ESSC 2026 affiche désormais les co-auteurs et des pastilles de diffusion en direct, l’impression a été repensée, et les archives des conférences ont été étoffées.",
            de: "Das Programmraster der ESSC 2026 zeigt nun Koautoren und Livestream-Plaketten, der Druck wurde überarbeitet, und das Konferenzarchiv wurde ergänzt.",
          },
        },
        {
          status: "shipped",
          version: "v2.25.0",
          notesUrl: notes("v2.25.0"),
          changes: 74,
          when: { en: "9 June 2026 · v2.25.0", fr: "9 juin 2026 · v2.25.0", de: "9. Juni 2026 · v2.25.0" },
          title: {
            en: "Ready for Stockholm",
            fr: "Prêt pour Stockholm",
            de: "Bereit für Stockholm",
          },
          desc: {
            en: "The pre-conference release: site-wide search, a public roadmap and a press kit, the whole interface pulled onto one brand blue with redesigned share cards, a markedly better mobile experience, and the ESSC 2026 run-up (countdown, downloadable programmes, add-to-calendar links).",
            fr: "La version d’avant-conférence : recherche sur tout le site, feuille de route publique et kit de presse, interface entièrement alignée sur le bleu de la marque avec des cartes de partage repensées, expérience mobile nettement améliorée, et la préparation de l’ESSC 2026 (compte à rebours, programmes téléchargeables, liens d’ajout au calendrier).",
            de: "Die Version vor der Konferenz: websiteweite Suche, eine öffentliche Roadmap und ein Pressekit, die gesamte Oberfläche auf das Markenblau ausgerichtet mit überarbeiteten Sharing-Karten, eine deutlich bessere mobile Nutzung und der Vorlauf zur ESSC 2026 (Countdown, herunterladbare Programme, Kalenderlinks).",
          },
        },
        {
          status: "held",
          event: true,
          when: { en: "11–12 June 2026 · Stockholm", fr: "11–12 juin 2026 · Stockholm", de: "11.–12. Juni 2026 · Stockholm" },
          title: {
            en: "ESSC 2026 — Stockholm",
            fr: "ESSC 2026 — Stockholm",
            de: "ESSC 2026 — Stockholm",
          },
          desc: {
            en: "The 9th Annual European Security Studies Conference at Stockholm University. The flagship gathering of the year.",
            fr: "La 9e Conférence annuelle d’études de sécurité européenne à l’Université de Stockholm. Le grand rendez-vous de l’année.",
            de: "Die 9. Jährliche Konferenz für Europäische Sicherheitsstudien an der Universität Stockholm. Das wichtigste Treffen des Jahres.",
          },
        },
        {
          status: "shipped",
          version: "v2.26.0",
          notesUrl: notes("v2.26.0"),
          changes: 94,
          when: { en: "25 June 2026 · v2.26.0", fr: "25 juin 2026 · v2.26.0", de: "25. Juni 2026 · v2.26.0" },
          title: {
            en: "Introducing the Anthology",
            fr: "L’Anthologie, désormais publique",
            de: "Die Anthologie wird vorgestellt",
          },
          desc: {
            en: "The European Security Studies Anthology becomes the site's flagship at /anthology, the single home for every paper and every scholar across nine editions, carried in the main navigation and linked out to the NetSec member directory. Members' own published research gains its own page at /publications, and a round of polish runs through the navigation, the share cards, the Initiative page and the board.",
            fr: "L’Anthologie des études de sécurité européennes devient la vitrine du site à l’adresse /anthology, le point d’accès unique à chaque communication et à chaque chercheur des neuf éditions, intégrée à la navigation principale et reliée à l’annuaire des membres de NetSec. Les publications propres de nos membres disposent désormais de leur page à l’adresse /publications, et une série de finitions touche la navigation, les cartes de partage, la page de l’Initiative et le conseil.",
            de: "Die Anthologie der Europäischen Sicherheitsstudien wird zum Aushängeschild der Website unter /anthology, dem zentralen Zugang zu jedem Beitrag und jeder Forschenden aus neun Ausgaben, in die Hauptnavigation aufgenommen und mit dem NetSec-Mitgliederverzeichnis verknüpft. Die eigenen Veröffentlichungen unserer Mitglieder erhalten nun eine eigene Seite unter /publications, und eine Reihe von Feinarbeiten betrifft die Navigation, die Sharing-Karten, die Initiative-Seite und den Vorstand.",
          },
        },
      ],
    },
    {
      label: { en: "Q3 2026", fr: "T3 2026", de: "Q3 2026" },
      sub: {
        en: "July · August · September",
        fr: "juillet · août · septembre",
        de: "Juli · August · September",
      },
      entries: [
        {
          status: "shipped",
          version: "v2.27.0",
          notesUrl: notes("v2.27.0"),
          changes: 83,
          when: { en: "19 August 2026 · v2.27.0", fr: "19 août 2026 · v2.27.0", de: "19. August 2026 · v2.27.0" },
          title: {
            en: "The Anthology Atlas and the recovered back catalogue",
            fr: "L’Atlas de l’Anthologie et les résumés retrouvés",
            de: "Der Anthologie-Atlas und die wiedergewonnenen Abstracts",
          },
          desc: {
            en: "The Anthology Atlas maps the whole conference corpus as an interactive graph, by paper and by co-authorship. Abstract recovery reaches back into the pre-Indico editions and the Anthology now shows coverage per year. Also in this cycle: the internship page, the Global Risks 2026 survey wave, the leadership announcement, and the ESSC 2027 announcement once date and venue firm up.",
            fr: "L’Atlas de l’Anthologie cartographie tout le corpus des conférences sous forme de graphe interactif, par communication et par co-signature. La récupération des résumés remonte jusqu’aux éditions d’avant Indico, et l’Anthologie affiche désormais la couverture par année. Également dans ce cycle : la page consacrée aux stages, l’édition 2026 de l’enquête Global Risks, l’annonce de la nouvelle direction, et l’annonce de l’ESSC 2027 dès que la date et le lieu seront arrêtés.",
            de: "Der Anthologie-Atlas kartiert das gesamte Konferenzkorpus als interaktiven Graphen, nach Beitrag und nach Ko-Autorschaft. Die Wiedergewinnung der Abstracts reicht bis in die Ausgaben vor Indico zurück, und die Anthologie zeigt nun die Abdeckung pro Jahr. Ebenfalls in diesem Zyklus: die Praktikumsseite, die Global-Risks-Umfrage 2026, die Ankündigung der neuen Leitung und die Ankündigung der ESSC 2027, sobald Datum und Ort feststehen.",
          },
        },
        {
          status: "shipped",
          version: "v2.28.0",
          notesUrl: notes("v2.28.0"),
          changes: 51,
          when: { en: "29 August 2026 · v2.28.0", fr: "29 août 2026 · v2.28.0", de: "29. August 2026 · v2.28.0" },
          title: {
            en: "A usable Atlas, and a citable theme vocabulary",
            fr: "Un Atlas utilisable, et un vocabulaire thématique citable",
            de: "Ein nutzbarer Atlas und ein zitierfähiges Themenvokabular",
          },
          desc: {
            en: "The seventeen research themes the Anthology indexes by are published as a vocabulary anyone can cite and reuse, each with a permanent identifier reachable from the map. The Atlas gains a grid of every pair of themes that share papers, and the Anthology now says how the conference is changing: how many presenters are there for the first time, and how much of the work is written alone.",
            fr: "Les dix-sept thèmes de recherche qui indexent l’Anthologie sont publiés sous forme de vocabulaire que chacun peut citer et réutiliser, chacun doté d’un identifiant permanent accessible depuis la carte. L’Atlas reçoit une grille de toutes les paires de thèmes qui partagent des communications, et l’Anthologie indique désormais comment la conférence évolue : combien d’intervenants viennent pour la première fois, et quelle part du travail est signée seul.",
            de: "Die siebzehn Forschungsthemen, nach denen die Anthologie indexiert ist, erscheinen als Vokabular, das sich zitieren und weiterverwenden lässt, jedes mit einer dauerhaften Kennung, die von der Karte aus erreichbar ist. Der Atlas erhält ein Raster aller Themenpaare, die sich Beiträge teilen, und die Anthologie zeigt nun, wie sich die Konferenz verändert: wie viele Vortragende zum ersten Mal dabei sind und wie viel der Arbeit allein verfasst wird.",
          },
        },
      ],
    },
    {
      label: { en: "Q4 2026", fr: "T4 2026", de: "Q4 2026" },
      sub: {
        en: "October · November · December",
        fr: "octobre · novembre · décembre",
        de: "Oktober · November · Dezember",
      },
      entries: [
        {
          // Planned until the release exists. scripts/release.sh offers to flip
          // this card, which is what adds the notes link, and a notesUrl written
          // ahead of the tag is a 404 the link checker rightly fails on.
          status: "shipped",
          version: "v2.29.0",
          notesUrl: notes("v2.29.0"),
          changes: 175,
          when: { en: "8 November 2026 · v2.29.0", fr: "8 novembre 2026 · v2.29.0", de: "8. November 2026 · v2.29.0" },
          title: {
            en: "Introducing Belvedere, the EISS blog",
            fr: "Présentation de Belvédère, le blog de l’EISS",
            de: "Belvedere, der EISS-Blog, stellt sich vor",
          },
          desc: {
            en: "Belvedere, the EISS blog, in three languages, a home page that leads with the next conference and shows the film, a paper of the day and the host cities, an accessibility statement that declares full conformance with the French RGAA standard, and the page for ESSC 2027 in Belgrade. The internal dashboard gives staff, the board and volunteers their apps, guides, dates and the state of the websites, in three languages.",
            fr: "Belvédère, le blog de l’EISS, en trois langues, une page d’accueil qui s’ouvre sur la prochaine conférence et présente le film, une communication du jour et les villes hôtes, une déclaration d’accessibilité qui déclare le site totalement conforme au RGAA, et la page de l’ESSC 2027 à Belgrade. Le tableau de bord interne donne à l’équipe, au conseil et aux bénévoles leurs applications, leurs guides, les dates et l’état des sites, en trois langues.",
            de: "Belvedere, der EISS-Blog, in drei Sprachen, eine Startseite, die mit der nächsten Konferenz beginnt und den Film, einen Beitrag des Tages und die Gastgeberstädte zeigt, eine Erklärung zur Barrierefreiheit, die volle Konformität mit dem französischen RGAA erklärt, und die Seite der ESSC 2027 in Belgrad. Das interne Dashboard bietet Team, Vorstand und Ehrenamtlichen ihre Apps, Anleitungen, Termine und den Stand der Websites, in drei Sprachen.",
          },
        },
        {
          status: "planned",
          version: "v2.30.0",
          milestone: "v2.30.0",
          when: { en: "10 December 2026 · v2.30.0", fr: "10 décembre 2026 · v2.30.0", de: "10. Dezember 2026 · v2.30.0" },
          title: {
            en: "A Research page, and the anniversary year prepared",
            fr: "Une page Recherche, et l’année anniversaire en préparation",
            de: "Eine Forschungsseite und die Vorbereitung des Jubiläumsjahres",
          },
          desc: {
            en: "A Research page and a Research menu group show partners and funders how a paper travels from the ESSC call to the Anthology and the prize. The header and footer carry the 10th-anniversary logo, and posts for the #EISS10 and #ESSC27 campaigns go out on LinkedIn and Bluesky on a schedule. Belvedere posts and news items can be dated ahead and appear on the morning they are due. Volunteer applications have their own form, and staff, board members and volunteers update their People card from My card. The Anthology views and the Atlas are shorter, and the internal dashboard gains Belvedere, Volunteers, Social media and Annual reports tabs.",
            fr: "Une page Recherche et un groupe Recherche dans le menu montrent aux partenaires et aux financeurs le parcours d’une communication, de l’appel de l’ESSC à l’Anthologie et au prix. L’en-tête et le pied de page portent le logo des dix ans, et les publications des campagnes #EISS10 et #ESSC27 paraissent sur LinkedIn et Bluesky selon un calendrier. Les billets de Belvédère et les actualités peuvent être datés à l’avance et paraissent le matin prévu. Les candidatures de bénévoles ont leur propre formulaire, et l’équipe, les membres du conseil et les bénévoles mettent à jour leur fiche de la page Équipe depuis Ma fiche. Les vues de l’Anthologie et l’Atlas sont plus courtes, et le tableau de bord interne reçoit les onglets Belvédère, Bénévoles, Réseaux sociaux et Rapports annuels.",
            de: "Eine Forschungsseite und eine Menügruppe Forschung zeigen Partnern und Geldgebern den Weg eines Beitrags vom ESSC-Call bis zur Anthologie und zum Preis. Kopf- und Fußzeile tragen das Logo zum zehnjährigen Bestehen, und die Beiträge der Kampagnen #EISS10 und #ESSC27 erscheinen nach Zeitplan auf LinkedIn und Bluesky. Belvedere-Beiträge und Neuigkeiten lassen sich vordatieren und erscheinen am Morgen ihres Datums. Bewerbungen für das Ehrenamt haben ein eigenes Formular, und Team, Vorstand und Ehrenamtliche aktualisieren ihre Karte auf der Team-Seite über Meine Karte. Die Ansichten der Anthologie und der Atlas sind kürzer, und das interne Dashboard erhält die Reiter Belvedere, Ehrenamt, Soziale Medien und Jahresberichte.",
          },
        },
      ],
    },
    {
      label: { en: "Q1 2027", fr: "T1 2027", de: "Q1 2027" },
      sub: {
        en: "January · February · March",
        fr: "janvier · février · mars",
        de: "Januar · Februar · März",
      },
      entries: [
        {
          status: "planned",
          version: "v2.31.0",
          milestone: "v2.31.0",
          when: { en: "20 February 2027 · v2.31.0", fr: "20 février 2027 · v2.31.0", de: "20. Februar 2027 · v2.31.0" },
          title: {
            en: "The 2027 programme",
            fr: "Le programme 2027",
            de: "Das Programm 2027",
          },
          desc: {
            en: "Accepted papers become the programme page for ESSC 2027, synced live from Indico, with the keynote announced alongside it and the practical information written around what is arranged. The page agrees with the live programme NetSec renders from the same source. The prize jury and the terms for the edition are published in the same release.",
            fr: "Les communications retenues deviennent la page du programme de l’ESSC 2027, synchronisée en direct depuis Indico, avec la conférence inaugurale annoncée en même temps et les informations pratiques rédigées à partir de ce qui est organisé. La page concorde avec le programme en direct que NetSec affiche depuis la même source. Le jury du prix et le règlement de l’édition sont publiés dans la même version.",
            de: "Aus den angenommenen Beiträgen entsteht die Programmseite der ESSC 2027, live aus Indico synchronisiert, mit der zugleich bekanntgegebenen Keynote und praktischen Hinweisen nach dem, was organisiert ist. Die Seite stimmt mit dem Live-Programm überein, das NetSec aus derselben Quelle rendert. Die Preisjury und die Bedingungen der Ausgabe erscheinen in derselben Version.",
          },
        },
      ],
    },
    {
      label: { en: "Q2 2027", fr: "T2 2027", de: "Q2 2027" },
      sub: {
        en: "April · May · June",
        fr: "avril · mai · juin",
        de: "April · Mai · Juni",
      },
      entries: [
        {
          status: "planned",
          version: "v2.32.0",
          milestone: "v2.32.0",
          when: { en: "2 April 2027 · v2.32.0", fr: "2 avril 2027 · v2.32.0", de: "2. April 2027 · v2.32.0" },
          title: {
            en: "The corpus as open data",
            fr: "Le corpus en données ouvertes",
            de: "Das Korpus als offene Daten",
          },
          desc: {
            en: "The French Anthology leaves beta on a declared scope (the interface, the seventeen theme labels and the abstracts of papers with at least one French-affiliated author). The corpus gains an analytical export with author affiliations matched to the standard registry of research organisations. The theme vocabulary is deposited with its own citable identifier, the corpus is deposited in a HAL collection and listed in Recherche Data Gouv, and an annual French-language note on the corpus rounds it out.",
            fr: "L’Anthologie en français sort de sa version bêta sur un périmètre déclaré (l’interface, les dix-sept intitulés de thèmes et les résumés des communications comptant au moins un auteur affilié en France). Le corpus reçoit un export analytique avec les affiliations rapprochées du registre standard des organismes de recherche. Le vocabulaire des thèmes est déposé avec son propre identifiant citable, le corpus est déposé dans une collection HAL et référencé dans Recherche Data Gouv, et une note annuelle en français sur le corpus complète l’ensemble.",
            de: "Die französische Anthologie verlässt den Beta-Status für einen erklärten Umfang (die Oberfläche, die siebzehn Themenbezeichnungen und die Abstracts aller Beiträge mit mindestens einer französischen Zugehörigkeit). Das Korpus erhält einen analytischen Export, dessen Zugehörigkeiten dem Standardregister der Forschungseinrichtungen zugeordnet sind. Das Themenvokabular wird mit eigener zitierfähiger Kennung hinterlegt, das Korpus wird in einer HAL-Sammlung hinterlegt und in Recherche Data Gouv verzeichnet, und eine jährliche französische Notiz zum Korpus rundet das Ganze ab.",
          },
        },
        {
          status: "planned",
          event: true,
          when: { en: "10–11 June 2027 · Belgrade", fr: "10–11 juin 2027 · Belgrade", de: "10.–11. Juni 2027 · Belgrad" },
          title: {
            en: "European Security Studies Conference 2027",
            fr: "Conférence européenne d’études de sécurité 2027",
            de: "Europäische Konferenz für Sicherheitsstudien 2027",
          },
          desc: {
            en: "The tenth annual conference, two days of panels and roundtables at the University of Belgrade, Faculty of Political Science, run jointly with the COST Action NetSec.",
            fr: "La dixième conférence annuelle, deux jours de panels et de tables rondes à la Faculté de sciences politiques de l’Université de Belgrade, organisée conjointement avec l’Action COST NetSec.",
            de: "Die zehnte Jahreskonferenz, zwei Tage mit Panels und Runden Tischen an der Fakultät für Politikwissenschaften der Universität Belgrad, gemeinsam mit der COST-Aktion NetSec ausgerichtet.",
          },
        },
        {
          status: "planned",
          version: "v2.33.0",
          milestone: "v2.33.0",
          when: { en: "30 June 2027 · v2.33.0", fr: "30 juin 2027 · v2.33.0", de: "30. Juni 2027 · v2.33.0" },
          title: {
            en: "The edition joins the archive",
            fr: "L’édition rejoint les archives",
            de: "Die Ausgabe geht ins Archiv",
          },
          desc: {
            en: "After the conference the edition moves into the archive on its own, and the abstracts are pulled from Indico so its papers read as fully as the earlier editions. The next year's page is parked ready at the same time.",
            fr: "Après la conférence, l’édition rejoint les archives d’elle-même, et les résumés sont récupérés depuis Indico afin que ses communications se lisent aussi complètement que celles des éditions précédentes. La page de l’année suivante est préparée dans la foulée.",
            de: "Nach der Konferenz wandert die Ausgabe von selbst ins Archiv, und die Abstracts werden aus Indico übernommen, damit ihre Beiträge so vollständig lesbar sind wie die der früheren Ausgaben. Zugleich wird die Seite für das Folgejahr vorbereitet.",
          },
        },
      ],
    },
  ],

  underWatch: [
    {
      status: "deferred",
      when: { en: "Trigger · Indico exposes form state", fr: "Déclencheur · Indico expose l’état du formulaire", de: "Auslöser · Indico gibt den Formularstatus preis" },
      title: {
        en: "Auto-detect registration state from Indico",
        fr: "Détection automatique de l’état des inscriptions depuis Indico",
        de: "Automatische Erkennung des Anmeldestatus aus Indico",
      },
      desc: {
        en: "Blocked: this Indico build doesn't expose registration-form state on the public or authenticated API, so the status pill stays a manual override.",
        fr: "Bloqué : cette instance Indico n’expose pas l’état du formulaire d’inscription via l’API publique ou authentifiée ; la pastille de statut reste donc réglée à la main.",
        de: "Blockiert: Diese Indico-Instanz gibt den Status des Anmeldeformulars weder über die öffentliche noch über die authentifizierte API preis, daher bleibt die Status-Plakette eine manuelle Einstellung.",
      },
    },
    {
      status: "deferred",
      when: { en: "Trigger · NetSec coordination", fr: "Déclencheur · coordination avec NetSec", de: "Auslöser · Abstimmung mit NetSec" },
      title: {
        en: "Generalise the Indico sync for NetSec",
        fr: "Généraliser la synchronisation Indico pour NetSec",
        de: "Indico-Synchronisierung für NetSec verallgemeinern",
      },
      desc: {
        en: "Reusing the live programme sync on the sister NetSec site. Waiting on coordination with the NetSec maintainers.",
        fr: "Réutiliser la synchronisation du programme en direct sur le site jumeau NetSec. En attente d’une coordination avec les responsables de NetSec.",
        de: "Die Live-Programmsynchronisierung auf der Schwesterseite NetSec wiederverwenden. Wartet auf Abstimmung mit den NetSec-Betreuern.",
      },
    },
    {
      status: "deferred",
      when: { en: "Trigger · source research", fr: "Déclencheur · recherche de sources", de: "Auslöser · Quellenrecherche" },
      title: {
        en: "Reconcile archive dates and narratives",
        fr: "Harmoniser les dates et récits des archives",
        de: "Archivdaten und -texte abgleichen",
      },
      desc: {
        en: "A few contradictory dates and narratives across the older archive pages. Needs source research before any contested fact is edited.",
        fr: "Quelques dates et récits contradictoires sur les anciennes pages d’archive. Nécessite une recherche de sources avant toute modification d’un fait contesté.",
        de: "Einige widersprüchliche Daten und Texte auf den älteren Archivseiten. Erfordert Quellenrecherche, bevor ein strittiger Fakt geändert wird.",
      },
    },
    {
      status: "deferred",
      when: { en: "Trigger · a concrete need", fr: "Déclencheur · un besoin concret", de: "Auslöser · ein konkreter Bedarf" },
      title: {
        en: "Parked until there's a reason",
        fr: "En attente d’une raison de les construire",
        de: "Zurückgestellt bis es einen Grund gibt",
      },
      desc: {
        en: "Ideas held back without a trigger: custom-domain board emails, a self-hosted newsletter, a multi-author CMS, analytics (the no-analytics stance is deliberate), and a multi-page member directory.",
        fr: "Des idées mises de côté faute de déclencheur : des adresses e-mail sur le domaine pour le conseil, une lettre d’information auto-hébergée, un CMS multi-auteurs, des statistiques de fréquentation (l’absence de suivi est un choix assumé), et un annuaire des membres.",
        de: "Ohne Auslöser zurückgestellte Ideen: E-Mail-Adressen auf der eigenen Domain für den Vorstand, ein selbst gehosteter Newsletter, ein Mehrautoren-CMS, Web-Analyse (der Verzicht darauf ist bewusst gewählt) und ein Mitgliederverzeichnis.",
      },
    },
  ],
};

// The most recent shipped release (last shipped entry in timeline order).
// The timeline renders every other shipped release collapsed by default and
// leaves this one expanded.
roadmap.lastShipped = roadmap.quarters
  .flatMap((q) => q.entries)
  .filter((e) => e.status === "shipped" && e.version)
  .map((e) => e.version)
  .pop() || null;

// The page renders newest first, furthest-future release at the top. The
// quarters above stay authored oldest first (flip-roadmap-card.mjs and the
// lastShipped lookup read them in that order), so the reversal happens here.
// Copies, not Array#reverse in place: Nunjucks' `reverse` filter mutates, and
// the same data object renders three locales.
//
// Each quarter also carries what the jump rail beside the timeline needs: an
// anchor id shared by all three locales ("q2-2027"), its version tags, and a
// phase. "current" is the quarter holding the next planned release, the same
// card roadmap-progress.js promotes to In progress.
// Versions arrive oldest first: two read as a list, more as a range.
const rangeLabel = (v) => (v.length > 2 ? `${v[0]}–${v[v.length - 1]}` : v.join(" · "));
const nextUp = roadmap.quarters
  .flatMap((q) => q.entries)
  .find((e) => e.status === "planned" && e.version);
roadmap.timeline = roadmap.quarters
  .slice()
  .reverse()
  .map((q) => ({
    ...q,
    entries: q.entries.slice().reverse(),
    id: q.label.en.toLowerCase().replace(/\s+/g, "-"),
    versions: rangeLabel(q.entries.filter((e) => e.version).map((e) => e.version)),
    phase: q.entries.includes(nextUp)
      ? "current"
      : q.entries.every((e) => e.status === "shipped" || e.status === "held")
        ? "past"
        : "future",
  }));

module.exports = roadmap;
