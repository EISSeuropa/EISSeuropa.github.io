# Notifications and failure alerts

Two rules apply to every workflow, script and automation in the three
EISS repositories (`EISSeuropa.github.io`, `netsec.github.io`,
`workspace-ops`) and to anything new built on Google Workspace. They
were set by the maintainer on 30 November 2026 and are mandatory.

1. **IT alerts go to admin@eiss-europa.com.** A failed run, an error, a
   missed heartbeat, an expired token or any other sign that a system is
   not working.
2. **Day-to-day notifications go to arthur.laudrain@eiss-europa.com.** A
   new volunteer application, a draft waiting to be sent, a Joining Form
   waiting for approval, a leaver checklist.

Nothing fails silently. An error that a script catches and carries on
from still sends an IT alert, or is counted as a problem on the
dashboard's Platform status tab, which turns its dot orange. Writing to
the log alone does not count.

## How each channel reaches the right inbox

| Channel | IT alerts (admin@) | Day-to-day notices (arthur.laudrain@) |
|---|---|---|
| Apps Script triggers | Every trigger is owned by admin@ and has a failure notification: immediately for the backups, daily for the rest. Google emails the owner | Not used |
| Apps Script `MailApp` | Errors a script catches: `alert_` emails `ADMIN` (see below) | To `COORDINATOR` in `intern-lifecycle` |
| GitHub Actions | `failure-alarm.yml` opens or threads an issue assigned to `vars.IT_ALERT_ASSIGNEES` | Issues and PRs assigned to `vars.NOTICE_ASSIGNEES` |
| Status web app | A problem or a missed stamp turns the dot on the Platform status tab orange or red | The Volunteers tab counts |
| Claude scheduled tasks | A failed or missed run is listed at the top of the Monday maintainer briefing, up to a week later (see below). Reports in issue #1939 | Emails from admin@ to arthur.laudrain@ (see below) |

GitHub notifies a person at the email address of their GitHub account,
so the repository variables decide the inbox:

- `IT_ALERT_ASSIGNEES`: the account whose notification email is
  admin@ (`EISSeuropa`, once its notification email is set to admin@).
- `NOTICE_ASSIGNEES`: the account whose notification email is
  arthur.laudrain@.

Until both variables are set, the workflows assign both maintainer
accounts, as before, so nothing goes unseen in the meantime.

## Workflows in this repository

`scripts/check-notification-map.py` fails the Build sanity check when a
workflow in `.github/workflows/` is missing from this table or from the
list in `failure-alarm.yml`.

| Workflow file | Runs | IT alert on failure | Day-to-day notice |
|---|---|---|---|
| `a11y-browser.yml` | PRs | Failure alarm (bot PRs only) | None |
| `abstract-coverage.yml` | Every four months | Failure alarm | Report issue |
| `belvedere-publish.yml` | Weekday mornings, by hand (#2349) | Failure alarm. A fault in the Doc or the row is in the run summary | PR to `NEWS_APPROVERS` |
| `campaign-metrics.yml` | Monthly | Failure alarm | Issue to `NOTICE_ASSIGNEES` |
| `check-social-credentials.yml` | By hand | Failure alarm | None |
| `close-milestone.yml` | By hand | Failure alarm | None |
| `deploy.yml` | Push, daily, PRs | Failure alarm. A deploy that hits the API rate limit waits for the reset and tries once more, with a warning on the run, and alarms only if that fails too (#2082) | None |
| `failure-alarm.yml` | When a listed workflow ends, and daily at 06:41 UTC for runs that failed at startup in the last 26 hours | Itself: a failed alarm shows in the Actions tab only, and its own failure is the one gap this table accepts | None |
| `i18n-drift.yml` | Push, PRs | Failure alarm (bot PRs only) | None |
| `link-check.yml` | Mondays, PRs. On Mondays and by hand it also checks that the two sites publish their search indexes with the same Pagefind version (#2480) | Failure alarm, also when the Pagefind versions differ | None |
| `linkedin-version-check.yml` | Monthly | Failure alarm | Bot PR |
| `news-merge.yml` | Publish label on a PR | Failure alarm (bot PRs only) | None |
| `news-preview.yml` | News PRs | Failure alarm (bot PRs only) | None |
| `news-publish.yml` | News issue labelled | Failure alarm | PR to the approvers |
| `roadmap-refresh.yml` | Daily | Failure alarm | None (auto-merged) |
| `sanity-check.yml` | PRs | Failure alarm (bot PRs only) | None |
| `semantic-neighbours.yml` | Tuesdays, push (#2484) | Failure alarm | None (auto-merged) |
| `social-post.yml` | Push to the news or campaign data, weekday mornings | Failure alarm, also for a held #EISS10 post or a failed NetSec reshare | None |
| `social-queue.yml` | Monthly, on the 15th | Failure alarm | PR to `NOTICE_ASSIGNEES` and `SOCIAL_ASSIGNEE` |
| `sync-board.yml` | Every second day | Failure alarm | PR to the profile approvers |
| `sync-conference-pace.yml` | Daily | Failure alarm | None (auto-merged) |
| `sync-indico.yml` | Daily | Failure alarm | Data PR |
| `sync-netsec-directory.yml` | Schedule | Failure alarm | None (auto-merged) |
| `sync-orcid.yml` | Mondays, push | Failure alarm | None (auto-merged) |
| `sync-publications.yml` | Mondays, push | Failure alarm | None (auto-merged) |
| `team-welcome.yml` | Thursdays: the weekly welcome and the weekly goodbye (#2324) | Failure alarm, including a network that did not post | None: both posts publish with no approval step, and the ledger PR is auto-merged |

## Apps Script triggers (owned by admin@)

As read in the Apps Script trigger list on 30 November 2026. The
authoritative list is the Triggers page of each project.

| Project | Function | Runs | Failure notification |
|---|---|---|---|
| EISS On/off-boarding | `processApproved` | Hourly | Daily |
| EISS On/off-boarding | `onFormSubmit` | Joining Form answer | Daily |
| EISS On/off-boarding | `offboardDue`, which also runs `scheduleMeetings_`, the volunteer meetings (#2414) | Daily | Immediately |
| EISS On/off-boarding | `markForDeletion`, which also sets missing Workspace profile photos from /board cards (#2426, IT alert "Profile photo not set") and sends the 2-step verification reminder a week after an account is created (#2430, IT alert "2-step verification reminder not sent") | Daily | Daily |
| EISS weekly backups | `nightlyBackup` | Mondays | Immediately (changed from daily on 30 November 2026) |
| EISS weekly backups | `restoreTest` | Monthly | Immediately |
| EISS Indico dates to calendar | `syncIndicoDates` | Daily | Daily |
| EISS release notes email | `sendReleaseNotes` | Daily | Daily |
| NetSec Directory export | `exportDirectory` | Daily | Daily |
| Belvedere reminders | `sendBelvedereReminders` | Daily (#2340) | Daily |

## Emails to people from Apps Script

| Project | Email | Sent to | IT alert on failure (admin@) | Day-to-day notice (arthur.laudrain@) |
|---|---|---|---|---|
| EISS On/off-boarding | Leaver email (`reminder_`, from `offboardDue`), 7 days before the End date, every role (#2324) | The leaver's EISS and personal addresses, cc admin@ and management@ | `alert_` "Leaver email not sent", and Error in Reminder sent, which the status line counts | Replies to the email (`replyTo`), and the leaver checklist (`checklist_`) for every role but Volunteer, whose own failure sends "Leaver checklist not sent" |
| EISS On/off-boarding | Volunteer meeting poll (`scheduleMeetings_`), 14 days before the meeting week of the onboarding, the Belvedere pitch and the off-boarding (#2414) | Each Active volunteer of the cohort, at the EISS address (and the personal address for the onboarding), replies to arthur.laudrain@ | `alert_` "Meeting <cohort>/<meeting>" or "Meetings not checked", and the meeting counts as a problem on the Volunteer accounts status line | None |
| EISS On/off-boarding | Volunteer meeting invitation, 5 days before the meeting week, from the "EISS volunteer meetings" calendar with a Meet link (#2414) | The cohort and arthur.laudrain@, by address (never internship@), sent by Google Calendar. No email when the event is deleted 60 days after the cohort ends (#2419) | As above, and `alert_` "Meeting event not deleted" when that deletion fails, which counts as a problem and is retried the next day | The booked time with who cannot attend and who did not answer. No free time when a poll should open, no time left at the close, or a poll already past: a notice to book by hand, and the meeting counts as a problem |
| Belvedere reminders | Reminder on a post's Due date, then every 7 days while the row is unchanged (#2340) | The owner of the next action in the Belvedere tracker, greeted by first name, cc the editor, replies to the editor | A failed run reaches admin@ through the trigger failure notification. A failed send or directory lookup counts as a problem on the status web app and is retried next run | Rows it cannot handle (owner not found, no owner, Due not a date), once per problem, and the dry-run previews |
| Belvedere reminders | Published notice, once per post (#2340) | The post's authors, greeted by first name, cc management@ and staff@ (the editor through staff@). With no author found, management@ and staff@ only | As above | A Published row with no Published URL or no author found, once |
| Belvedere reminders | Booking notice, once per post set to Ready, with its publication day (#2349). The same run sets a row to Published when its post is on the website | The post's authors, greeted by first name, cc the editor. With no author found, the editor only | As above. A failed write to the tracker or an unreadable `/blog/index.json` counts as a problem on the status web app and is retried next run | None |

## Caught errors and notices in `workspace-ops`

The gaps listed here until December 2026 were closed by `workspace-ops`
PR #71, merged on 30 November 2026.

- In `intern-lifecycle`, every `catch` that used to write only to the
  log now calls `alert_(step, error)`. It emails `ADMIN` with the
  project, the step and the error, at most once per step per day.
- `intern-lifecycle` sends three day-to-day notices to `COORDINATOR`:

| Function | Notice | When |
|---|---|---|
| `onFormSubmit` | "Joining Form waiting for approval: name, role" | Each Joining Form answer |
| `processApproved` | "Volunteer applications received: N", with the name and cohort of each | Hourly, for applications since the last notice |
| `markForDeletion` | "Ready to delete: name, account" | Daily, for rows newly marked in that run |

- In backups, directory-export, indico-dates and release-notes,
  `heartbeat_` is the last call of each run and rethrows, so the
  trigger's failure notification reaches admin@.
- The Tests workflow in `workspace-ops` runs
  `.github/scripts/check-silent-catch.mjs`. It fails on a `catch` that
  only calls `console.*` or `Logger.log`, unless the line carries
  `// ok-silent: reason`.

## Claude scheduled tasks (EISS Claude Team account)

Scheduled tasks on the maintainer's EISS Claude Team account. Each run is a fresh cloud session. The schedule, prompt and run history of each are on the account's scheduled tasks page. The briefing, the supervisor drafts and the backlog sweep append a row per run to the "Claude scheduled tasks ledger" Sheet in EISS Restricted > DevOps, which also records the items already handled so that nothing is done twice.

| Task | Runs | IT alert on failure | Day-to-day notice |
|---|---|---|---|
| Monday maintainer briefing | Mondays, 08:35 Casablanca time | None. A Monday with no briefing in the inbox means that it failed | Email from admin@ to arthur.laudrain@: Claude tasks that failed, PRs to merge, alarms, drafts to send, volunteers, Belvedere, deadlines and system status |
| Daily supervisor drafts | Weekdays, 09:38 Casablanca time | Monday maintainer briefing | Email from admin@ to arthur.laudrain@ for each Belvedere first pass (tracked suggestions in the draft) and each reference letter draft (a Doc in EISS Restricted) |
| Monthly documentation consistency review | 3rd of each month, 09:51 Casablanca time | Monday maintainer briefing | Report in issue #1939 |
| Quarterly backlog sweep | 10 January, April, July and October, 09:38 Casablanca time | Monday maintainer briefing | Report in issue #1939 and an email from admin@ to arthur.laudrain@. It only comments on issues |
| Decisions log fortnightly update | 1st and 15th of each month | Monday maintainer briefing | Report in issue #1939 |
| NetSec monthly report | First working day of each month | Monday maintainer briefing | Email from admin@ to management@ and staff@ |
| Close clasp advisories issue #2258 | Wednesdays, until #2258 is closed, then it deletes itself | Monday maintainer briefing | A comment on #2258 |

The Monday maintainer briefing is the only check on the other tasks. It reads their last runs, the ledger's rows of the past seven days and, in the week of the first working day of the month, whether the NetSec monthly report was sent. What it finds goes to arthur.laudrain@ with the rest of the briefing, not to admin@. The Daily maintainer triage, which checked the tasks each day, re-ran failed workflows and commented on member-data PRs, was deleted on 23 December 2026. A person now does the last two.

None of these tasks merges a pull request, deletes a file or shares one. Drafts, applications and other personal data stay in Google Workspace and go only to arthur.laudrain@.

## Adding or changing an automation

Before the PR is merged, the automation:

- sends its failures to admin@, through a trigger failure notification
  owned by admin@, the failure alarm, or an `MailApp` email to `ADMIN`
- sends any notice meant for a person to arthur.laudrain@, or to the
  group whose job it is, never to admin@
- counts every error it catches as a problem on the status web app, or
  sends an IT alert for it
- uses the shared email template for any email to EISS people, which adds
  the "EISS INTERNAL" and "Automated email" labels (`email-kit/` in
  `workspace-ops`, #2558). An email to someone outside EISS carries
  neither label
- has its row in the table for its repository here (or in its own
  repository's equivalent), and in the EISS DevOps handbook section
  "Notifications and failure alerts".
