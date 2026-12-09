# Internship and volunteering handbook

For people who have joined the EISS as a volunteer or on a
*convention de stage*, and want to know how the work is actually done.
[/internship.html](https://eiss-europa.com/internship.html) covers the
cohort dates, the tracks and the terms of the placement. This file covers everything operational, and it is the one to
come back to once the induction call is over.

English only. The public page is translated. This file changes every
cycle, so it is not.

---

## Cohorts

Volunteers join in one of three fixed cohorts a year, eight weeks each,
with at most four people per cohort. The dates and application windows
are in [`src/_data/cohorts.json`](../src/_data/cohorts.json), which the
internship page reads in all three languages. Add next year's cohorts
there, and a cohort drops off the page once its end date passes.

Applicants apply through the volunteer application form, a Google Form
whose address is `volunteerFormUrl` in `src/_data/site.js`. The page
gives the internship coordinator's address, arthur.laudrain@
(`volunteerContactEmail`), for questions. internship@ is the volunteers'
shared inbox, not a contact for applicants.

| Cohort | Dates | Call out by | Applications close |
|---|---|---|---|
| Winter 2027 | 4 January to 26 February | 13 November 2026 | 4 December 2026 |
| Spring 2027 | 1 March to 30 April | 29 January | 19 February |
| Autumn 2027 | 27 September to 26 November | 30 July | 20 August |

No new placement starts between 1 May and the Annual Conference
(Belgrade, 10 and 11 June 2027).

Each cohort has three online group meetings with the coordinator:
onboarding in week 1 (60 minutes), the Belvedere pitch in week 4
(90 minutes, also the mid-placement review) and off-boarding in week 8
(60 minutes). The `intern-lifecycle` project books them through an
availability poll and invites the volunteers from the "EISS volunteer
meetings" calendar (#2414). In the first week volunteers also agree a
track and one output with their supervisor.
Before they leave, they update their Volunteer handbook role section,
set the roster handover columns to Yes, ask to join the alumni group and
fill in the exit form. The form carries their name and asks what they
did during the placement (tasks, outputs, who they worked with), which
EISS keeps for its archive and for reference letters. The exit email
links it with the name filled in. Its answers are deleted two years
after they were sent (#2296) and feed the programme review (#1632).

A returning volunteer acts as cohort lead for each intake. The
operational detail (the roster, the handbook role sections, the first-day
steps) lives in the Drive, not here.

## Applications and joining

How an applicant becomes a volunteer, and what is kept for how long.
The code is the `intern-lifecycle` project in the private
`EISSeuropa/workspace-ops` repository, whose `README.md` has the detail
(#2268). Staff follow the same steps in the Staff handbook, in Drive.

1. The applicant fills in the volunteer application form. Answers land
   in the "Volunteer applications" Sheet in EISS Restricted > Interns
   and staff.
2. A reviewer sets Status: Shortlisted, Accepted, Deferred, Declined or
   Withdrawn. Deferred also needs the later cohort, picked in Deferred
   to. A blank Status counts as New. Every applicant gets a reply within a
   week of the closing date. After that week, applications still New
   turn the Applications tile on `/internal.html` orange.
3. For an Accepted application the lifecycle script makes a Gmail draft
   in admin@'s Drafts, with a Joining Form link that has the name, email
   address and cohort filled in. A Declined application gets a draft
   decline. Arthur gets an email for each draft, and for an offer it says
   what the applicant's university needs. A person signs and sends the
   draft. The script never sends it, and a withdrawn application gets
   none (#2273).
4. A Deferred application gets a deferral draft the same way. It tells
   the applicant there is no place in the cohort they hoped for, that
   their application is kept for the cohort in Deferred to without a new
   application, and the date of the reply. The day after that cohort's
   applications close, Status turns back to New, Arthur gets one list,
   and the application is reviewed with that call. Its offer or decline
   then names the later cohort (workspace-ops#81).
5. The applicant fills in the Joining Form, and the approval, the
   account and the Intern roster row follow as for any volunteer. The
   roster's Track comes from the areas named in the application.

```mermaid
flowchart TD
  A["Applicant fills in the volunteer application form<br/>(linked from eiss-europa.com/internship.html)"] --> B["New row in Volunteer applications<br/>Status: New"]
  B --> C{"Reviewer sets Status"}
  C -->|"Shortlisted"| S["Shortlisted: decided later"]
  S -.-> C
  C -->|"Declined"| X["Decline draft in admin@,<br/>Arthur emailed"]
  X --> X2["A person checks, signs and sends it"]
  X2 --> D
  C -->|"Withdrawn"| D["Closed on is stamped"]
  D --> E["Row and form answer deleted<br/>60 days later"]
  C -->|"Deferred, with a later cohort<br/>in Deferred to"| Y["Deferral draft in admin@,<br/>Arthur emailed"]
  Y --> Y2["A person checks, signs and sends it"]
  Y2 --> Y3["The day after the later cohort's<br/>applications close: Status New,<br/>Arthur emailed"]
  Y3 -.-> C
  C -->|"Accepted"| F["Gmail draft in admin@ with a<br/>pre-filled Joining Form link,<br/>Arthur emailed"]
  F --> G["A person checks, signs and sends it"]
  G --> H["Applicant fills in the Joining Form"]
  H --> I["New row in EISS people lifecycle<br/>Status: Pending"]
  I --> J["Arthur ticks Approved"]
  J --> K["Script creates the EISS account,<br/>adds it to internship@ and sends the welcome"]
  K --> L["Placement: cohort start to cohort end"]
  L --> M["Exit checklist 7 days before the end"]
  M --> N["15 days after the end: removed from internship@<br/>and suspended"]
  N --> O["30 days later: Ready to delete"]
  O --> P["Arthur deletes the account<br/>and transfers its Drive to admin@"]
  L -.-> Q["Application deleted<br/>3 months after the placement ends"]
```

### Reviewing an application

```mermaid
sequenceDiagram
  autonumber
  actor Applicant
  participant Form as Application form
  participant Sheet as Volunteer applications
  actor Reviewer
  participant Script as EISS On/off-boarding
  participant Dash as Dashboard (Volunteers tab)
  participant Drafts as admin@ Drafts
  Applicant->>Form: Applies before the closing date
  Form->>Sheet: New row, Status blank (counts as New)
  Script->>Dash: Counts: applications, to review, accepted
  Reviewer->>Sheet: Sets Status: Shortlisted, Accepted, Deferred (with Deferred to), Declined or Withdrawn
  Note over Reviewer,Dash: Reply within a week of the closing date. Applications still New after that turn the tile and the tab dot orange.
  Script->>Sheet: Reads Accepted, Declined and Deferred rows (hourly)
  Script->>Drafts: One draft per row: an offer with a pre-filled Joining Form link, a decline, or a deferral naming the later cohort
  Script->>Sheet: Writes the date in Joining Form draft, Decline draft or Deferral draft
  Script->>Reviewer: Emails Arthur that a draft is waiting, with the university's needs for an offer
  Reviewer->>Drafts: Checks, signs and sends the draft
  Drafts->>Applicant: Offer with the Joining Form link, decline or deferral
  Script->>Sheet: The day after the later cohort's applications close, Deferred turns New (daily)
  Script->>Reviewer: Emails Arthur the applications back for review
  Note over Applicant,Sheet: Applicants send questions to internship@eiss-europa.com
```

### What is deleted when

Declined and withdrawn applications go 60 days after the Status was
set. Accepted ones go 3 months after the placement ends. The script
deletes the Sheet row and the form's copy of the answers.

```mermaid
flowchart TB
  subgraph Rec["Joining records"]
    direction LR
    C1["Joining Form answers of someone who has left"] -->|"12 months after the End date"| C2["Row and form answer deleted"]
    C3["Intern roster row"] -->|"12 months after the End date"| C4["Row deleted"]
  end
  subgraph Acc["Volunteer EISS account"]
    direction LR
    B1["End date"] -->|"14 days active, then next day"| B2["Removed from internship@<br/>and suspended"] -->|"30 days"| B3["Ready to delete"] -->|"by hand"| B4["Deleted, Drive to admin@"]
  end
  subgraph App["Volunteer applications"]
    direction LR
    A1["Declined or Withdrawn<br/>(Closed on stamped)"] -->|"60 days"| A2["Row and form answer deleted"]
    A3["Accepted"] --> A4["Placement ends"] -->|"3 months"| A5["Row and form answer deleted"]
    A6["New, Shortlisted or Deferred"] --> A7["Kept until the Status changes"]
  end
  App ~~~ Acc ~~~ Rec
```

## Your first week

**Nothing here is a test.** If a step does not work, say so and we fix
it. That is the whole of the expectation.

1. **You have a point of contact.** They wrote to you when you joined.
   Ask them anything, including whether something is worth doing at
   all. There is no question that is too basic, and there is no
   check-in you are failing by not sending.
2. **Send us your GitHub account name.** We add you to the repository
   with it. If you have never used GitHub, say so. We set it up with
   you on a call, and it is not a prerequisite for anything.
3. **Agree a track and one output.** In your first week, with your
   supervisor. Before you leave, the exit form asks what you did.
4. **Have a look around the corpus.** [The Anthology](https://eiss-europa.com/anthology.html)
   is what most of the work here touches. Ten minutes clicking through
   it will make the task list mean something.
5. **Bookmark the apps dashboard.** [internal.eiss-europa.com](https://internal.eiss-europa.com)
   lists the apps EISS uses, such as Indico, Drive and Meet. Choose
   "Volunteer" to narrow the list. Each app asks for its own sign-in.

## Claiming a task

Open work lives on the
[`help wanted` label](https://github.com/EISSeuropa/EISSeuropa.github.io/labels/help%20wanted).
Everything there is real outstanding work with a tracked issue behind
it. None of it is an exercise invented for a volunteer, and if we run
out of real work we will tell you rather than making some up.

**The labels, and what each one is telling you.**

- **`help wanted`** is the pickup signal. Somebody has checked that the
  issue is still true, that it does not need a password or an account
  you will not have, and that it is finishable by one person. If it is
  not on this label, it is not because we forgot: it is because it
  needs a decision that is not ours to delegate, or nobody has checked
  it recently enough to hand it over.
- **`needs-review`** says what happens at the end. Your work gets read
  by a maintainer who accepts it, asks for changes, or declines it.
  This is not a comment on you. It is on every task we delegate, and it
  is why you can take something on without carrying the risk of getting
  it wrong.
- **`good first issue`** is a subset of `help wanted`, not a separate
  queue: the tasks that assume no knowledge of this repository. Start
  here if you want one, but nothing stops you taking anything else on
  the list instead.

Each tagged issue also carries a comment saying what was verified and
what to settle before starting. **Read that comment before the issue
body**, because where the two disagree the comment is newer.

If you find that an issue is already done, or that its premise no longer
holds, say so on the issue. That is a real contribution and it is
credited like any other. Three issues were closed or re-scoped that way
while this label set was being prepared.

**To take something**, comment on the issue or pull request saying you
are picking it up. That is the whole protocol. Nobody assigns you work
you did not choose.

**When you get stuck**, say so early rather than late. A question after
twenty minutes costs the project nothing. A week of quiet silence costs
it a volunteer, which is the failure mode we actually see.

**To hand something back**, comment saying you would rather not carry
on with it. No reason needed, and it counts against nothing. Work you
started and stopped is still work you did, and we would rather know
than have it sit there looking claimed.

## The two review jobs, in detail

Both are open pull requests waiting on a named person. Both are
judgement work, which is why they are waiting on a person rather than
being merged.

### PR #1264 — the ROR affiliation matches

The corpus holds 389 distinct affiliation strings as the authors wrote
them. `scripts/match-ror.mjs` resolves them against the
[Research Organization Registry](https://ror.org), which gives each
institution a stable identifier and, usefully, a country. That is what
finally makes questions about the geography of the corpus answerable.

The automated pass accepted 291 of 389 and left 98 for review.

**The thing to understand before you start: the confidence score is not
a proxy for correctness.** Two errors are already sitting in the
*accepted* set:

- `Geschwister-Scholl-Institute for Political Science` matched an
  unrelated Hungarian institute at 0.97. It is LMU Munich.
- `European University Institute, Italy / Paris 1` matched the EUI
  alone, silently dropping the French half of a dual affiliation.

And in the review tail, 26 entries have a top candidate scoring 0.99 or
better that ROR itself declined to choose. Some of those are wrong in a
way the high score conceals:

- `European Council of Foreign Relations` matched `European Council`.
- `European Union Institute for Security` matched `European Union`.

Those are different organisations. So reading the score and clicking
accept produces confident wrong numbers on the site, which is worse
than the honest "we do not know" it would replace.

**Two rules the review has to hold**, both settled in #1248:

- The programme string stays authoritative and is what renders on the
  site. The ROR match is an annotation next to it, never a replacement.
  Affiliations are historical and ROR is current, so resolve the
  institution as printed and do not update anyone to where they work
  now.
- An unmatched string resolves to `null`, explicitly. No guessing.
  Anything derived from this mapping has to be able to state its own
  coverage, and a guess breaks that.

The tail is defence academies, ministries and think tanks, which is
exactly the set an automated matcher is worst at. Expect to search for
the institution rather than recognise it.

### PR #1265 — the French abstract translations

Thirty-six papers have a French-affiliated author and thirteen of those
carry an abstract. The pull request holds draft French for all
thirteen, held back from the site until a French speaker signs them
off.

Two things to know before reading them.

**These are EISS translations, not the authors' words.** The English
abstract stays authoritative and is what the site renders. Whether an
author should be asked before we publish a French version of their own
abstract is still open in #1224.

**Five of the thirteen English originals are themselves defective**,
and each is flagged per slug under `sourceIssues` rather than quietly
smoothed over:

| Paper | Defect |
|---|---|
| Nuclear Futures (2026) | Switches person mid-text |
| Multilateral Maritime Exercises (2024) | Garbled clauses and a stray parenthesis |
| Changing Threat Perceptions (2023) | Truncated, stops mid-argument |
| Climate Change and the US Military (2019) | Grammatical error in the source |
| Norway and the Arctic (2019) | An escaping artefact in the text |

The drafts translate for sense rather than reproducing the errors.
**That is a judgement you are expected to be able to overrule**, which
is the reason each one is flagged instead of hidden. If you think a
defect should be carried across rather than tidied, say so on the pull
request.

The truncated one is worth chasing at source. The corpus is carrying a
partial abstract, which is a data problem rather than a translation
problem.

## House style

The full rules are in `CLAUDE.md` §6 and §7. The short version:

- **British English.** Not American, and not mixed within a document.
- **No em dashes and no semicolons.** Use a comma, a full stop, or
  parentheses. Both patterns read as machine-written and a careful
  reader notices.
- **No manufactured triplets.** If there are two items, write two.
- **Pick one name for a thing and reuse it.** Calling the same object
  "the script", then "the sync", then "the workflow" across three
  sentences is the most reliable tell that nobody reread the paragraph.
- **Say the thing plainly.** Short beats elaborate. Our readers are
  scholars and journalists, not developers, and none of them care how
  the site is built.

## How your writing gets published

If your track produces a brief, this is the path it takes.

1. **You agree the piece at induction.** One output per person. The cap
   is real, and it exists because our reviewing capacity is the binding
   constraint rather than your willingness.
2. **First draft by week six.** That leaves two weeks for an edit
   before your exit review, and a draft that arrives in the last days
   does not get the attention it deserves.
3. **We read it and come back to you.** Expect substantive comments
   rather than a yes or no, and expect at least one round.
4. **We may decide not to publish a piece.** This is stated in advance
   on purpose. Anything published carries the EISS name and a permanent
   URL, so it cannot be quietly withdrawn later. A decision not to
   publish is a judgement about a text and nothing else, and it does
   not affect your credit for the rest of your work.
5. **Where deserved, we offer co-authorship** with the coordinator. It
   is offered where the contribution earns it rather than by default.

## Where your name ends up

- **A byline** on anything you write that we publish.
- **The contributors list** on the internship page, for the tracks that
  produce no byline. Indexing and data review are credited by name with
  a link to what you did. We ask before adding anyone, because a
  published name is not something you can quietly withdraw later.
- **The CHANGELOG**, per batch of work, which is the durable record in
  the repository itself.

## Where else to look

| Doc | Why you would read it |
|---|---|
| [`architecture.md`](architecture.md) | What the site is built from and how the data flows. |
| [`anthology-corpus-note.md`](anthology-corpus-note.md) | What the corpus contains, where it came from, and what it cannot support. |
| [`publication-matching.md`](publication-matching.md) | The matcher and review queue behind linking papers to published versions. |
| [`i18n.md`](i18n.md) | How French and German work here, and the drift checker. |
| `CLAUDE.md` (repo root) | Project-wide conventions. §6 and §7 are the writing ones. |
