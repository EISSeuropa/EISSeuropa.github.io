# Belvedere publishing pipeline

How a Belvedere post goes from Ready in the tracker to eiss-europa.com and LinkedIn on the first Tuesday of the month (#2349). Two people approve: the editor sets the tracker row to Ready, and the maintainer merges the publishing pull request.

## The steps

![The Belvedere publishing workflow: the editor sets the row to Ready, Belvedere reminders books the day, the publishing pull request opens, the maintainer merges it, the post goes live, the LinkedIn post goes out and the row is set to Published, with the exceptions beside the steps they affect](images/belvedere-publishing.png)

The diagram's source is `images/belvedere-publishing.svg`. To change it, edit the SVG and render the PNG at twice its size (1360 by 1330 pixels) with the Inter font installed. The DevOps handbook links to a copy of the PNG in Drive.

1. The editor sets the post's row in the Belvedere tracker to Ready.
2. The Belvedere reminders script (`belvedere-reminders/` in EISSeuropa/workspace-ops) books the publication day on its next daily run: the first Tuesday of a month at least 7 days ahead, one post a month. It writes the day in Due and "Approve the publishing pull request" in Next action, and emails the authors with the editor copied.
3. From the Wednesday six days before that day, `belvedere-publish.yml` (weekdays, 06:17 UTC) opens the publishing pull request on `belvedere/<slug>`, assigned to `NEWS_APPROVERS`. It holds the post in English from the Google Doc, the French and German versions (machine translations), the news item dated the publication day (LinkedIn only), and the square post image.
4. The maintainer checks it, edits the branch if needed, and merges it with the `publish` label, any day before the publication day.
5. On the day, the 04:15 UTC deploy shows the post and its news item (`src/_data/releaseDay.js`), and the 07:41 UTC run of `social-post.yml` posts it on LinkedIn.
6. The Belvedere reminders run that morning finds the post in `/blog/index.json`, sets the row to Published with its address, and emails the authors with management@ and staff@ copied.

If the pull request is not merged by the day, nothing is published. The Ready row's Due date has come, so the reminders email the owner of its next action. Merge it, change the Due date in the tracker and the `date` in the four files on the branch, and it goes out on the new day.

The repository is public, so the post's text is public from the Wednesday the pull request opens.

## The Google Doc layout

The run reads the Doc in the Draft column of the row, exported as Markdown. It expects:

```
Europe's Starlink problem: what Ukraine shows us about New Space     (Title or Heading 1 style)
Author: Irina Sofronie
Author note: EISS volunteer, 2026
Summary: One or two sentences, 300 characters at most with "New post on Belvedere by <author>. "

The lede: one paragraph of three or four sentences.

Dependency on Starlink in Ukraine                                     (Heading 2 style)
The body...
```

- Author is the byline, as the person writes their name. Author note is optional.
- The page address is the title before its colon: `/blog/europes-starlink-problem.html`.
- Links stay links. Images are not moved yet: a Doc with images stops the run, and the images go on the branch by hand, as `src/blog/blog.11tydata.js` describes.
- A Doc that does not follow the layout stops the run with a line saying what to change, in the run summary that the failure alarm issue links to. Fix the Doc and run the workflow by hand with the post's title, or wait for the next weekday.

The same layout is in "Belvedere editorial guidelines" (EISS Team drive), under "Layout of the draft".

## The image and the news item

The image is the "EISS Belvedere post" template from "EISS social post templates" in Claude Design, copied as an SVG in `card_svg()` in `scripts/belvedere-pr.py` and rendered by `scripts/card_raster.py`. It shows the title, the summary's first sentence, the author and the date. Change the copy by hand when the Design template changes.

The news item's summary is "New post on Belvedere by <author>. <summary>", or the summary alone when that is over 300 characters. The LinkedIn post opens with the title and author, then the lede, then "Read it in English, French or German." and the hashtags (#EISS10 in 2027). Edit `social.linkedin` on the branch to change it. The preview comment shows the result.

## Set-up (once, by the maintainer)

The weekday run has been on since 2 December 2026, with the repository variable `BELVEDERE_PIPELINE_ENABLED` set to `true`. Set it to `false` to pause the weekday run. A run by hand (Actions > Open the Belvedere publishing PR > Run workflow) always goes, for testing.

### 1. Google access, read only, without a stored key

GitHub Actions proves who it is to Google with a short-lived token (Workload Identity Federation). Google lets only this repository's `master` branch act as one service account, and that account can only read what is shared with it. Run these in Cloud Shell (console.cloud.google.com, the terminal icon) or with `gcloud` on a Mac, signed in as an EISS Google Cloud administrator.

```bash
PROJECT=eiss-belvedere            # an existing EISS project, or a new one
gcloud projects create "$PROJECT" --organization="$(gcloud organizations list --format='value(name.segment())' --limit=1)"   # skip if it exists
gcloud config set project "$PROJECT"
NUMBER=$(gcloud projects describe "$PROJECT" --format='value(projectNumber)')

gcloud services enable iam.googleapis.com iamcredentials.googleapis.com sts.googleapis.com sheets.googleapis.com drive.googleapis.com

gcloud iam service-accounts create belvedere-pipeline --display-name="Belvedere publishing pipeline"
SA="belvedere-pipeline@$PROJECT.iam.gserviceaccount.com"

gcloud iam workload-identity-pools create github --location=global --display-name="GitHub Actions"
gcloud iam workload-identity-pools providers create-oidc eiss-site --location=global --workload-identity-pool=github \
  --display-name="EISSeuropa.github.io" \
  --issuer-uri="https://token.actions.githubusercontent.com" \
  --attribute-mapping="google.subject=assertion.sub,attribute.repository=assertion.repository,attribute.ref=assertion.ref" \
  --attribute-condition="assertion.repository=='EISSeuropa/EISSeuropa.github.io' && assertion.ref=='refs/heads/master'"

gcloud iam service-accounts add-iam-policy-binding "$SA" --role=roles/iam.workloadIdentityUser \
  --member="principalSet://iam.googleapis.com/projects/$NUMBER/locations/global/workloadIdentityPools/github/attribute.repository/EISSeuropa/EISSeuropa.github.io"

echo "GCP_WIF_PROVIDER=projects/$NUMBER/locations/global/workloadIdentityPools/github/providers/eiss-site"
echo "GCP_SERVICE_ACCOUNT=$SA"
```

No billing account is needed. The project holds no key: there is nothing to rotate or to put in the password manager.

### 2. Share the tracker and the folder with the service account

In Drive, share the Belvedere tracker and the Belvedere pipeline folder with the service account's address, as Viewer, with "Notify people" unticked. The account is outside eiss-europa.com, so Drive refuses the share when the EISS Team shared drive allows members only. Then, in the shared drive's settings, allow people outside EISS to access files, or ask the Workspace administrator (admin.google.com > Apps > Google Workspace > Drive and Docs > Sharing settings) to allow sharing with this one address.

### 3. GitHub settings

Settings > Secrets and variables > Actions, in this repository:

| Name | Kind | Value |
|---|---|---|
| `GCP_WIF_PROVIDER` | Variable | The first line printed in step 1 |
| `GCP_SERVICE_ACCOUNT` | Variable | The second line printed in step 1 |
| `BELVEDERE_TRACKER` | Variable | The tracker's Sheet ID, from its address between `/d/` and `/edit` |
| `ANTHROPIC_API_KEY` | Secret | An API key from the EISS Claude Console organisation, kept in the password manager |
| `ANTHROPIC_MODEL` | Variable | The Claude model for the translations, as on netsec.github.io |

`AUTOPR_TOKEN` and `NEWS_APPROVERS` are already set for the news PRs.

### 4. Test, then turn on

1. Run the workflow by hand with the title blank. With no row at Ready, it ends with "No Ready post is due a pull request today", which shows that the Google sign-in and the tracker read work. A 403 means step 2 is missing. An error in the sign-in step means a variable from step 1 is wrong.
2. With a post at Ready and its Doc in the layout above, run it by hand with the post's title. Check the pull request it opens. Close it and delete its branch if it is not ready, or keep it.
3. Set the variable `BELVEDERE_PIPELINE_ENABLED` to `true` (done on 2 December 2026).

How EISS operates it and who holds the Google Cloud project: the DevOps handbook (EISS Restricted > DevOps).
