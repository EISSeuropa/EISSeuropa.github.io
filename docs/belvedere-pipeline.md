# Belvedere publishing pipeline

How a Belvedere post goes from Ready in the tracker to eiss-europa.com and LinkedIn on the first Tuesday of the month (#2349). Two people approve: the editor sets the tracker row to Ready, and the maintainer merges the publishing pull request.

## The steps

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

To add to "Belvedere editorial guidelines" in the EISS Team drive.

## The image and the news item

The image is the "EISS Belvedere post" template from "EISS social post templates" in Claude Design, copied as an SVG in `card_svg()` in `scripts/belvedere-pr.py` and rendered by `scripts/card_raster.py`. It shows the title, the summary's first sentence, the author and the date. Change the copy by hand when the Design template changes.

The news item's summary is "New post on Belvedere by <author>. <summary>", or the summary alone when that is over 300 characters. The LinkedIn post opens with the title and author, then the lede, then "Read it in English, French or German." and the hashtags (#EISS10 in 2027). Edit `social.linkedin` on the branch to change it. The preview comment shows the result.

## Set-up (once, by the maintainer)

The workflow is off until the repository variable `BELVEDERE_PIPELINE_ENABLED` is `true`. Before that:

1. Google access, read only, without a stored key: in a Google Cloud project, create a service account, give it Viewer access to the Belvedere tracker and to the Belvedere pipeline folder in the EISS Team drive, turn on the Sheets and Drive APIs, and create a Workload Identity Federation pool and provider for GitHub Actions restricted to `EISSeuropa/EISSeuropa.github.io`. Set the variables `GCP_WIF_PROVIDER` (the provider's full name) and `GCP_SERVICE_ACCOUNT` (its address).
2. The variable `BELVEDERE_TRACKER`: the tracker's Sheet ID.
3. The secret `ANTHROPIC_API_KEY` and the variable `ANTHROPIC_MODEL` (the Claude model for the translations), as on netsec.github.io.
4. `AUTOPR_TOKEN` and `NEWS_APPROVERS`, already set for the news PRs.
5. Run the workflow by hand with a Ready row's title, check the pull request, then set `BELVEDERE_PIPELINE_ENABLED`.

When it is on, take the Publication checkboxes the pipeline now does (news item, tracker set to Published) out of the Belvedere post issue form.

How EISS operates it and who holds the Google Cloud project: the DevOps handbook (EISS Restricted > DevOps).
