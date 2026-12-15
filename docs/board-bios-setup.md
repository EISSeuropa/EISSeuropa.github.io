# Setting up the board-bios Google Form

This guide walks through creating the Google Form, linking it to a Sheet,
and wiring the published Sheet into the sync workflow.
**One-time setup, ~30 minutes.** After this, board updates are:

1. A board / support-team member submits or updates their bio via the Form.
2. The workflow runs itself every second day at 05:30 UTC. To pick a
   submission up sooner, go to Actions → *Sync board bios from Google
   Form* → *Run workflow*.
3. A PR appears. You review the diff (one file, `src/_data/board.json`)
   and click Merge.

A second reader can do step 3 (#2135). The PR is assigned to the accounts in
the repository variable `PROFILE_APPROVERS` (GitHub logins separated by
commas), next to the maintainer. One of them reads the diff and applies the
`publish` label, and `.github/workflows/news-merge.yml` merges the PR once the
four required checks pass. The label merges only a PR that changes
`src/_data/board.json` and headshots in `src/assets/images/board/`, and only
for those accounts. With the variable unset, only the repository owner can
use the label. `docs/news-publishing.md` has the detail.

## How the pipeline works

```
Google Form ──► Google Sheet ──► sync-board.yml (every 2 days) ──► PR ──► review + merge ──► /board.html
```

Two repo-side moving parts:

- **`scripts/board-source.json`**: the Sheet's published-CSV URL, the
  column mapping (which question text maps to which JSON field), and
  the **roles** table (which role labels the Form dropdown offers,
  and where each appears on the page).
- **`scripts/sync-board.py`**: the script. Reads the Sheet, builds
  `src/_data/board.json`, opens a PR. No-ops cleanly while `csv_url`
  is empty.

There is no allowlist. The Form URL is private (shared with board
members directly), and every workflow run produces a PR that you
review before it lands. If something unexpected comes through, you
just don't merge.

### Links to check

The link check (`link-check.yml`) skips the `board-sync/auto` PRs, so
`sync-board.py` checks every link that a run adds or changes and lists
doubtful ones under **Links to check** in the PR body, one line per
person and link ([#2287](https://github.com/EISSeuropa/EISSeuropa.github.io/issues/2287)).
The entry stays as the person wrote it. Correct the answer in the bios
sheet, or ask the person, then run the sync again.

- Without the network: a LinkedIn link must be on `linkedin.com`, an
  ORCID link on `orcid.org` with a valid iD, an X link on `x.com` or
  `twitter.com`, a Bluesky link on `bsky.app`, and every host needs a
  domain ending.
- With the network: the host must have a DNS record (this catches
  `www.hugo`, which became `https://www.hugo` in #2281), and a page
  that answers 404 or 410 is listed. Like `check-links.sh`, a 403, 429,
  999, 5xx or timeout is not listed, and hosts in
  `scripts/link-check-skip-domains.txt` get the DNS lookup only.

Links already on the page are not checked again. The weekly link check
on `master` covers them.

### My card

`/my-card.html` (`src/my-card.njk`, eiss-europa.com/my-card) redirects
to "My card", a web app in workspace-ops `intern-lifecycle`
([#2293](https://github.com/EISSeuropa/EISSeuropa.github.io/issues/2293)).
Signed in with an EISS account, it opens this Form pre-filled with the
person's newest answer, or else with their card in `board.json` (found
by name) and their Joining Form role, or else with their name. The two
consents and the photo are never pre-filled. A pre-filled link opens a
new response, so a new photo can be uploaded each time, and a blank
photo keeps the current one. The redirect target is the web app's
address, which stays the same across deploys (`WEB_APPS` in
workspace-ops). How the web app finds a card, and the link for people
without an EISS account, are in that folder's README.

## Where the Form lives

The live Form, "Create or update my EISS Board entry", its response
Sheet and the folder of uploaded headshots belong to
**admin@eiss-europa.com**, in a folder of its My Drive. They are not in
a shared drive, because Google Forms does not allow file-upload
questions in a Form stored in one. The account's English locale is why
`scripts/board-source.json` maps the timestamp and email columns to
*Timestamp* and *Email address*.

Until 2 November 2026 the Form lived on the legacy account
eissnetwork@gmail.com (#1988). Google cannot transfer ownership from a
personal account, so it was copied and the new copy started with an
empty Sheet. The sync never removes an entry from `board.json`, so
every member keeps their card until they next submit the new Form.
Once it stops accepting responses, the old Form and Sheet stay on
eissnetwork@gmail.com as a read-only archive.

The Form is separate from the *Joining Form* that creates EISS
accounts (#1986). One publishes a profile and is resubmitted whenever
a bio changes. The other grants access and is filled in once.

### Rows from the Joining Form

New people also reach `/board` through the Joining Form, which ends
with an optional profile made of this Form's own questions (all but
the name, role, cohort and headshot). When Arthur approves a newcomer
who ticked the consent box, the "EISS On/off-boarding" Apps Script
(`workspace-ops`) appends a row to this Form's response Sheet: a
timestamp, their new EISS address, the full name, the role answer
(Volunteer, Staff, Board Member, or the leadership title management
picks), the cohort and the profile answers. Personal email and dates
stay in the private lifecycle sheet.

The sync treats that row like any other response. The person adds
their headshot later by submitting this Form, signed in with their
EISS account. Dedup by email keeps the newer row, and any answer left
blank keeps the value already in `board.json`.

### Social media consent and the join date

This Form asks **Social media** straight after the website consent
(#2219). It is a required choice between two answers, added by the
one-off `addSocialConsent` in the "EISS On/off-boarding" Apps Script
(`workspace-ops`). The Joining Form asked it too until 27 November 2026,
when `trimProfilePage` removed it with the rest of that form's profile
page (#2293). Answers given there before that date were copied to this
Form's sheet on approval and still count.

> I agree that EISS may name me and show my photo, role and institution
> in its posts on social media, such as LinkedIn and Bluesky, including a
> welcome post when I join. I can withdraw this consent at any time.

> No, leave me out of EISS's social media posts.

A checkbox would not do. The newest row replaces the older ones, and a
person who agreed and later updates their card through My card, which
never pre-fills this answer, would leave an unticked box that reads as a
withdrawal.

`scripts/sync-board.py` maps the column as `socialConsent` in
`board-source.json` and writes `"socialConsent": true` on the entry of
someone who agreed. A No drops the field. A blank answer, from a row
older than the question, keeps the value already in `board.json`. The
flag is public, like the rest of `board.json` and the published Sheet.

The sync also stamps `joined`, the UTC date a person first lands in
`board.json`, on new entries only. A returning person keeps theirs, and
everyone listed before the field existed has none. The weekly welcome
post reads both fields (`docs/news-publishing.md`, *Weekly welcome*).

### The profile address

Every entry carries a `slug`, the person's address on `/board`
(`/board/<slug>.html` and the card's `#<slug>` anchor). The sync sets it
once, when the person first appears, from the name as the site writes
it, title included ("Dr Jane Doe" gives `dr-jane-doe`). After that it
never changes, so adding or dropping a title in the Form leaves the
address where it was (#2284). Edit `slug` by hand only to move a
profile on purpose, and expect the old address to return the 404 page.

## Step 1 · Create the Form

1. Go to <https://forms.google.com> and create a new blank form.
2. Title it **Update your EISS bio**. Suggested description:
   > For EISS board and support-team members. Submit (or re-submit)
   > your bio for the public page at
   > <https://eiss-europa.com/board.html>. Takes ~5 minutes. You can
   > edit your response later via the link in your confirmation email.
3. Add these questions, **in this order, with the exact text below**.
   If you rename a question, mirror the change in
   `scripts/board-source.json` (`columns` map).

| # | Question text | Type | Required? |
|---|---|---|---|
| 1 | **Title** | Dropdown — see *Q1 options* below | ✅ |
| 2 | **Full name** | Short answer | ✅ |
| 3 | **What is your role at EISS?** | Dropdown — see *Q3 options* below | ✅ |
| 4 | **Do you have functional responsibilities?** | Checkboxes — see *Q4 options* below | ✅ |
| 5 | **Position or current role (e.g. PhD candidate, Associate Professor, Policy analyst)** | Short answer | ✅ |
| 6 | **Institution or organisation** | Short answer | ✅ |
| 7 | **Country** | Dropdown, one choice per country | ✅ |
| 8 | **Public email (optional)** | Short answer | ⬜ |
| 9 | **Short bio (max. 300 words)** | Paragraph | ⬜ |
| 10 | **Research keywords (comma-separated, 3 to 5 suggested)** | Short answer | ⬜ |
| 11 | **Working Group involvement (tick all that apply)** | Checkboxes | ⬜ |
| 12 | **Personal or institutional website (optional)** | Short answer | ⬜ |
| 13 | **ORCID iD (optional)** | Short answer | ⬜ |
| 14 | **LinkedIn URL (optional)** | Short answer | ⬜ |
| 15 | **X / Twitter URL (optional)** | Short answer | ⬜ |
| 16 | **Bluesky URL (optional)** | Short answer | ⬜ |
| 17 | **Mastodon URL (optional)** | Short answer | ⬜ |
| 18 | **Headshot photo (optional)** | File upload — image only — max 5 MB | ⬜ |
| 19 | **Volunteer cohort (optional)** | Multiple choice | ⬜ |
| 20 | **I consent to publication of my bio on eiss-europa.com** | Checkboxes — single option | ✅ |
| 21 | **Social media** | Multiple choice, agree or decline (#2219) | ✅ |

The live Form asks these in a different order (checked on 27 November 2026). The sync matches answers by question title, so the order does not matter.

**Q1 options** (the honorific title). The sync prepends the chosen title to
the full name, so the card renders e.g. "Prof. Jane Doe". "None" prepends
nothing. The script accepts any value, so this list is the Form's set rather
than a hard constraint:

- Prof.
- Dr
- M
- Mr
- Mx
- None

**Q3 options**, which must match exactly a `label` or an `aliases`
value in `scripts/board-source.json` → `roles` table:

- *(None — leave blank)* → falls through to *Board Member* (tier 100)
- Founding and Honorary Director
- Co-Director
- Secretary-General
- Treasurer
- Board Member
- Volunteer
- Staff

Volunteer and Staff are aliases of Support Staff, so both appear in
the Support Staff section on `/board`. They replaced a single "Support
Staff (incl. volunteers)" choice ([#2288](https://github.com/EISSeuropa/EISSeuropa.github.io/issues/2288)),
which stays an alias for the earlier answers. workspace-ops
`intern-lifecycle` sets the two choices on the Form with
`splitSupportStaffRole`.

**Q4 options**, which must match values in `scripts/board-source.json` →
`functional_responsibilities` list. A member can hold a Functional
Responsibility independently of their formal role, and can hold several
(Arthur is a Board Member and the Technology, Conference and
Volunteering coordinator). Google Forms writes ticked checkboxes as one
comma-separated cell, and the card renders one pill per value:

- Technology Coordinator
- Events Coordinator
- Communications Coordinator
- Conference Coordinator
- Volunteering Coordinator

> **Role vs Functional Responsibility.** *Role* drives which section
> the card lands in (Leadership / Board Members / Support Staff) and
> the sort order within it. *Functional Responsibility* is rendered
> as a quiet pill alongside the role on the card. It is purely
> descriptive, not used for sorting or grouping.

Functional responsibilities are for staff, board members and management only. The sync drops them when the role answer is Volunteer, an earlier answer included, and keeps them when it is Staff, whatever the cohort says. For an older answer of "Support Staff", it falls back to the cohort: an answer that names a volunteer cohort drops them. The lifecycle script also sends a volunteer's Joining Form answer as "None" (workspace-ops `intern-lifecycle`).

In *Settings → Responses*, set:

- **Collect email addresses → Verified**
  This requires Google sign-in (the verified address auto-fills
  from the signed-in account, and the sync uses it to dedupe).
- ☑ **Allow response editing**: members can tweak non-photo
  fields via the confirmation-email link.
- ☐ **Limit to 1 response**: leave **unchecked**. Multiple
  submissions per signed-in account are intentional: the sync's
  email-based dedup keeps the latest by timestamp, and members
  resubmit the form when they need to replace their photo (see
  the *Photo replacement workflow* note in Step 5 below).

### Disclaimer to add to the Form

Google Forms doesn't let a respondent replace a file upload when
they edit a previous response. They see the old file and have no
way to remove it (see the *Known limitations* in this repo's issue
tracker for the long version). Set the **Form description** (top
of the form) to include:

> *Want to update your photo?* Google Forms does not let you replace
> a file upload when editing an existing response. Submit a fresh
> response (using this same form URL, not the edit link from your
> confirmation email) and the sync will overwrite your old entry
> with the new one. For non-photo updates, the edit link works fine.

And on the **Headshot photo (optional)** question, set its
**Description** to:

> Already submitted once and want to change your photo? Don't edit.
> Submit a fresh response. The file-upload field is locked by
> Google Forms after the first submission.

### Cohort question: volunteers

Q19 (**Volunteer cohort (optional)**, Multiple choice) is for
volunteers, the only contributors whose card leaves `/board` on a
date known in advance. Everyone else leaves it blank, and their
departure is a hand edit of `board.json`.

The choices are the cohorts in `src/_data/cohorts.json` that have not
ended, such as "Winter 2027 (4 January to 26 February 2027)". Nobody
edits them by hand: the "EISS On/off-boarding" Apps Script
(`workspace-ops`) resets them every morning, and its one-off
`upgradeForm` puts the question in place of the old *Internship end
date* (#1986). Its description reads:

> Volunteers only. Your card moves to EISS community on /board a
> week after your cohort ends.

The sync looks the answer up in `cohorts.json` and writes the
cohort's `end` to `board.json` as `roleEndDate` (ISO `YYYY-MM-DD`), and
its `key` as `cohort` (`winter-2027`). A blank answer keeps the `cohort`
already in `board.json`, and a Staff answer drops it. The weekly welcome
and goodbye read `cohort`, so a volunteer whose end date later comes
from the lifecycle sheet stays with their cohort (#2305).

When the person has an Active row in the EISS people lifecycle sheet
with an End date, that date wins over the cohort and the old answer
(#2300). The sync reads it from the status web app (`WORKSPACE_STATUS`
in `src/_data/systemHealth.js`), which lists only people who already
have a card, and names each date it took in the PR body under "End
dates from the lifecycle sheet". An extension or an early exit is then
typed once, in the sheet, and reaches the card at the next sync, within two days.
If the app cannot be read, the sync keeps the cohort's date.
The label is built the same way on both sides, so a cohort renamed in
`cohorts.json` only matches once the script has refreshed the choices.
Responses from before the change keep their *Internship end date*
column, which the sync still reads when the cohort is blank. The
field key stays generic so it can also be hand-set on a former Board
Member's entry when election minutes record a departure.
`src/_data/boardSorted.js` applies a 7-day grace at build time and
moves expired entries into `pastMembers` for the folded footer on
`/board`. The daily-rebuild workflow re-evaluates this with each
build, so the transition is automatic. Empty / unparseable values
leave the entry permanent, with no silent surprises.

## Step 2 · Link the Form to a Sheet

In the Form's *Responses* tab, click the green Sheets icon → *Link to
Sheets* → *Create a new spreadsheet*. Each response will land as a row
in the linked Sheet, with the Form questions as column headers.

## Step 3 · Publish the Sheet as CSV

The workflow reads the Sheet via its *publish to web* CSV URL: no
authentication, just a long unguessable URL.

1. In the Sheet, *File → Share → Publish to web*.
2. **Link** tab:
   - Document picker → *Form Responses 1*.
   - Format → **Comma-separated values (.csv)**.
3. ☑ *Automatically republish when changes are made*.
4. **Publish**, confirm.
5. Copy the URL. It looks like
   `https://docs.google.com/spreadsheets/d/e/<id>/pub?gid=<gid>&single=true&output=csv`.

## Step 4 · Wire the URLs into the repo

Open `scripts/board-source.json` and fill in:

```json
{
  "sheet": {
    "csv_url": "https://docs.google.com/spreadsheets/d/e/.../pub?gid=...&single=true&output=csv"
  },
  "form_url": "https://forms.google.com/...",
  ...
}
```

- `csv_url`: the URL from Step 3 (the script reads this).
- `form_url`: the public Form URL (top right of the Form editor →
  *Send → 🔗 Link*).

If the columns in your Sheet are spelled slightly differently from
the values in `columns` (e.g. your Google account's locale renamed
*Timestamp* to *Horodateur*), update `columns` to match the exact
header text in the Sheet.

Commit. The workflow will pick it up on its next run.

## Step 5 · Photo permissions — the one Google quirk

Files uploaded via Google Forms land in a private Drive folder. For
the sync script to download them, they need to be readable without
auth.

In Google Drive, find the Form's auto-created folder (under
*My Drive → Update your EISS bio (File responses)*). Right-click →
*Share* → set general access to **Anyone with the link → Viewer**.
This inherits to every file uploaded later.

(If you'd rather control sharing per file, do the same right-click →
*Share* dance on each upload as submissions arrive. More secure, more
work, fine for ~20 board members.)

### Photo replacement workflow

Google Forms locks the file-upload field once a response has been
submitted. Editing the response shows the old file but offers no
way to remove it. To replace a photo, the respondent has two paths:

**Standard path: submit a fresh response.** Because we leave
"Limit to 1 response" unchecked (see Step 1), members can submit
the form again with a fresh file upload. The sync's email-based
dedup keeps the most recent submission per email, so the new entry
overwrites the old. The old response stays in the spreadsheet (and
the old file stays in the Drive folder), but the rendered card
reflects the latest submission. Operator action: none. The daily
sync workflow handles it.

**Emergency hatch: `photoOverride`.** For the rare case where a
respondent can't use the form (lost access, technical issue, urgent
swap), the operator can hand-set the photo:

1. The respondent emails you the new photo.
2. You add the file to `src/assets/images/board/`. Any filename works,
   ideally something stable like `firstname-lastname-2026.jpg`.
3. Open `src/_data/board.json`, find the person's entry, and add:
   ```json
   "photoOverride": "/assets/images/board/firstname-lastname-2026.jpg"
   ```
4. Commit + push. The card immediately picks up the new photo.

The sync script preserves `photoOverride` across runs. It's never
overwritten by what's in the Form. To revert to the Form's photo
again, delete the `photoOverride` line.

### Cleaning up old photo files in Drive

Each fresh submission uploads a new file to the Form's response
folder, and the old ones stick around. At ~22 board members with
photo updates every year or two, that's negligible bloat. Purge
manually once a year if it bothers you. Look at the modified date
on each file and delete anything that isn't the latest per
respondent.

## Step 6 · Test the workflow

After Step 4, trigger the workflow manually:

1. *Actions → Sync board bios from Google Form → Run workflow*.
2. Wait ~30 s.
3. If the Sheet has at least one submission, a PR opens on
   `board-sync/auto`. If it doesn't, the run is a clean no-op.

## Step 7 · Share the Form with the board

Send the Form URL to board + support-team members directly. Sample:

> Subject: Update your EISS bio
>
> Dear colleague,
>
> We've automated the maintenance of <https://eiss-europa.com/board.html>.
> If you'd like to update your photo, affiliation, role, or research
> themes, please fill in this short form (~5 minutes):
>
>   <https://forms.google.com/your-form-url>
>
> Submissions go into a private Google Sheet that we sync to the
> website on demand. You can edit your response any time using the
> link in your confirmation email.
>
> The Form URL is shared only with current EISS members. Please do
> not forward it without checking with us first.

## Adding or changing a role

The Form dropdown and the script must agree on role labels. To add a
new role (e.g. "Liaison Officer"):

1. Edit the Form's "Your role" dropdown to add the new option.
2. Edit `scripts/board-source.json` → `roles` table and append:
   ```json
   { "label": "Liaison Officer", "kind": "board", "tier": 50 }
   ```
   `tier` controls where on the page the new role appears (lower =
   higher up). Tiers 1–4 are the existing leadership tiers, 100 is the
   default for Board Member.
3. Commit, merge, run the workflow.

If a submitter picks a role label that isn't in the table (e.g. you
forgot Step 2), the script falls back to "Board Member" and logs a
warning visible in the PR body.

## Adding a new country

Every non-empty `country` in `board.json` needs a flag.
`scripts/check-board-flags.mjs` runs in the Build sanity job, which is a
required check, and fails when a country has no alias in
`src/_data/countryFlags.js` or when a flag code there has no SVG in
`src/assets/images/flags/` or in the built `_site/` (#1836, #2103). So
when a submitter enters a country the site has not seen before, or
misspells one, the weekly `board-sync/auto` PR goes red and cannot
merge until it is fixed.

The CI log names the person and the country. To fix it:

1. For a misspelling, ask the submitter to correct their Form entry,
   or correct the cell in the Sheet, and re-run the workflow.
2. For a real new country, add its lowercase name (and any common
   variants) to `ALIASES` in `src/_data/countryFlags.js`, mapped to
   the ISO 3166-1 alpha-2 code.
3. If the code is new, add `<code>.svg` to `src/assets/images/flags/`
   from [HatScripts/circle-flags](https://github.com/HatScripts/circle-flags)
   (MIT).
4. Open a small PR. Once it merges, update the sync PR's branch so
   its checks re-run.

Check it locally with `npm run build && node scripts/check-board-flags.mjs`.
The lookup matches the templates (lowercase, trimmed), so case and
surrounding spaces do not matter. An empty country is allowed and shows
no flag. Removing an SVG also means removing every alias that points at
its code, since the check covers every code in the table, used or not.

## Editing or removing a bio

- **Edit the Sheet directly.** The response sheet is just data:
  correct typos, fix affiliations, etc. The next sync picks up your
  edits.
- **Remove a member.** Two steps:
  1. Delete their row in the Sheet (otherwise the next sync will
     re-add them).
  2. Edit `src/_data/board.json` to remove their entry. Open a small
     PR. The sync script never deletes entries by itself. Removal is
     always a deliberate, human-reviewed action.

Their old photo file stays in `src/assets/images/board/` until you
delete it manually.

## Pinning a link the Form gets wrong

Editing `src/_data/board.json` by hand does not hold: the next sync
rebuilds the entry from the Sheet and writes the Form's value back.
That happened in 2026 to a board member's website link, whose site
then served no working HTTPS, so the `https://` URL in the Form was
dead in a real browser and failed the external-link CI gate on every
HTML-touching PR. It was corrected by hand and reverted by the next
sync ([#1115](https://github.com/EISSeuropa/EISSeuropa.github.io/issues/1115)).
The pin below held it until the site served HTTPS again, and was
removed on 15 December 2026.

To pin a link, add a row to `url_overrides` in
`scripts/board-source.json` (the table is empty now):

```json
"url_overrides": {
  "https://www.example.org": "http://www.example.org"
}
```

Keyed by the exact value the Form holds, not by person, so it needs no
name matching and follows the link if it moves to another entry.
`sync-board.py` applies the table after normalisation, just before
`board.json` is written, and prints a line per pin it applied.

Reach for this only when the Form value is genuinely unusable and the
submitter cannot be reached to correct it. The better outcome is always
the submitter fixing their own entry, at which point delete the row.

## Exporting / archiving the data

`src/_data/board.json` is the canonical export, version-controlled in
this repo. The Sheet itself is also exportable via *File → Download →
CSV / XLSX*.
