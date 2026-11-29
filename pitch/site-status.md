# Pitch site and video status

Last checked: 27 October 2026.

This is the working tracker for which demos are ready to pitch, which need a data/template catch-up, and what each walkthrough video needs. Update this when a site is rebuilt, a video is spliced, or a prospect is sent anything.

## Current position

- **Latest canonical build:** Paul Gillingham's isolated preview (`/tmp/paulgillingham-review-v19`) is on the current chassis feature set and post-Birmingham race data. It has no repo output or pitch video yet.
- **Eight repo video sites:** Josh, Tom/TR, Jamie, Gabby, Faisal, Jade, Graham/Elation and Zara are **fully current for site review**. They have the 26 October owner-tools upgrade plus the post-Birmingham race catalogue, countdown wording/contrast, active city-tab contrast, Ask-link fixes and fresh sample Results/travel/race-mate data.
- **Gregor & Hattie:** protected personalised demo with its own approved video. It is **fully current for site review**: the bespoke public content/campaign is preserved while the six-race catalogue, events season list, London countdown, predictor choices and owner-workspace routes are current.
- **Older/non-video demos:** do not pitch these without a rebuild or explicit review. Several still carry older feature sets, Fuel links or stale Birmingham data.

## Video-backed pitch sites

| Site                               | Site status                                                                                                                                    | Video status                                                    | Recommended video work                                                                                                                                                                                     |
| ---------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Josh Harrison / `joshharrison`     | Fully current: owner tools and six-race catalogue verified; no stale Birmingham race data.                                                     | Repo video dated 23 Oct.                                        | **Cut in, not reshoot.** Replace/insert countdown + Calendar & Travel sequence, then refresh the Desk/Campaigns/Programmes/Content chapter. Keep approved branding, coaching, partner and closing footage. |
| Tom Redmond / `trainedbytr`        | Fully current: owner tools and six-race catalogue verified; provider/sign-ins still unverified where applicable.                               | Repo video dated 23 Oct.                                        | **Cut in, not reshoot.** Same race-calendar/countdown and owner-tools insert. Keep verified coaching funnel wording.                                                                                       |
| Jamie Barker / `jamiebarker`       | Fully current: owner tools and six-race catalogue verified; provider/sign-ins still unverified where applicable.                               | Repo video dated 23 Oct.                                        | **Cut in, not reshoot.** Same page-boundary splice points.                                                                                                                                                 |
| Gabby / `getfitgabby`              | Fully current: owner tools and six-race catalogue verified; provider/sign-ins still unverified where applicable.                               | Repo video dated 23 Oct.                                        | **Cut in, not reshoot.** Same page-boundary splice points.                                                                                                                                                 |
| Faisal / `faisalpma`               | Fully current: owner tools and six-race catalogue verified; provider/sign-ins still unverified where applicable.                               | Repo video dated 23 Oct.                                        | **Cut in, not reshoot.** Same page-boundary splice points.                                                                                                                                                 |
| Jade Skillen / `jadeskillen`       | Fully current: owner tools and six-race catalogue verified; provider/sign-ins still unverified where applicable.                               | Repo video dated 23 Oct.                                        | **Cut in, not reshoot.** Same page-boundary splice points.                                                                                                                                                 |
| Graham / `elationfitness`          | Fully current: owner tools and six-race catalogue verified; provider/sign-ins still unverified where applicable.                               | Repo video dated 23 Oct.                                        | **Cut in, not reshoot.** Same page-boundary splice points.                                                                                                                                                 |
| Zara / `coachedbyzara`             | Fully current: owner tools and six-race catalogue verified; provider/sign-ins still unverified where applicable.                               | Repo video dated 23 Oct.                                        | **Cut in, not reshoot.** Same page-boundary splice points.                                                                                                                                                 |
| Gregor & Hattie / `racetoframe`    | Fully current and protected: bespoke public content/campaign preserved; six-race catalogue, countdown, predictor and owner workspace verified. | Approved Desktop video dated 25 Oct, not the 23 Oct repo batch. | **Cut in, not reshoot.** Replace only the Coach's View / owner-tools section and any race-date footage. Do not reopen public content, podcast, product campaign or approved closing footage.               |
| Paul Gillingham / `paulgillingham` | Latest isolated canonical preview only: `/tmp/paulgillingham-review-v19`; Fuel hidden; London next; Dublin included.                           | No walkthrough video yet.                                       | **Record fresh.** First record after Chris approves the staged preview; no reshoot question.                                                                                                               |

## Other generated demos — not pitch-ready as-is

These directories exist but are behind the current pitch standard. Do not send them until they are rebuilt from canonical chassis or deliberately reviewed and patched.

| Site / slug      | Current state                                                                                    | Action before use                                                        |
| ---------------- | ------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------ |
| `burgonfitness`  | Legacy-style generated output; old Desk/tool set; Fuel links present; stale race content.        | Rebuild from canonical chassis only if this prospect is revived.         |
| `fennellfitness` | Legacy-style generated output; old Desk/tool set; Fuel links present; stale race content.        | Rebuild from canonical chassis only if revived.                          |
| `georgegrayson`  | Older chassis-mode output, but lacks the latest owner-workspace pages and current race set.      | Rebuild/patch before pitching.                                           |
| `gym64`          | Legacy-style generated output; old Desk/tool set; Fuel links present.                            | Rebuild before any pitch use.                                            |
| `htcfisher`      | Legacy-style generated output; old Desk/tool set; Fuel links present.                            | Rebuild before any pitch use.                                            |
| `hustle`         | Legacy-style generated output; old Desk/tool set; Fuel links present.                            | Rebuild before any pitch use.                                            |
| `hyroxdoncaster` | Legacy-style generated output; old Desk/tool set; Fuel links present.                            | Rebuild before any pitch use.                                            |
| `kore`           | Legacy-style generated output; old Desk/tool set; Fuel links present.                            | Rebuild before any pitch use.                                            |
| `mayaokafor`     | Neutral/test chassis output, not a personalised prospect build.                                  | Regenerate from canonical chassis before using as the template showcase. |
| `nutrifit`       | Legacy-style generated output; old Desk/tool set; Fuel links present.                            | Rebuild before any pitch use.                                            |
| `pacegym`        | Legacy-style generated output; old Desk/tool set; Fuel links present.                            | Rebuild before any pitch use.                                            |
| `station9`       | Older chassis-mode showcase output; lacks the current private workspace set and stale race data. | Regenerate before using as the clean template demo.                      |
| `roxjaya`        | Internal/own-site folder, not a coach prospect demo.                                             | Keep separate from prospect pitch readiness.                             |

## Site catch-up completed for the eight video sites and G&H

Applied as targeted maintenance to the same demos, preserving approved content:

1. Refreshed `data/cities.json` and `data/events.json` to the current six-city post-Birmingham set: Dublin, Singapore, London, Melbourne, Hong Kong and Manchester; countdown next = Amazon HYROX London, 2 Dec 2026.
2. Removed stale Birmingham references from user-facing cards, calendars, predictor choices, sample Results rows and travel/news copy.
3. Ported the latest canonical shared fixes: city-tab contrast, cross-page Ask/contact links, countdown today/tomorrow wording and protected image/provenance corrections.
4. Re-checked desktop 1280px and mobile 390px, including public pages and private owner-workspace routes.

## Video edit decision

**Current call: no existing video needs a full reshoot.** The approved footage is still usable. The new elements are page-level and can be cut in at natural chapter/page boundaries using the established resplice approach.

Required inserts for the eight:

- updated countdown and Calendar & Travel after the Birmingham → London/Dublin data refresh;
- updated Desk chapter covering Bookings, Finance, Campaigns, Programmes and Content/Platform Setup;
- any visible Ask/contact navigation or city-tab footage if it appears prominently.

Required insert for G&H:

- updated owner-workspace/return-flow section only, preserving the protected public tour and approved product/podcast sections.

Fresh recording needed for:

- **Paul Gillingham**, because there is no finished walkthrough video yet.

## Before any send

- Confirm the demo being sent is the reviewed version, not an older repo output.
- Check race dates again if the send date moves.
- Play the final video at the joins and check the updated race and Desk chapters.
- Record the actual sent/demo URL and video file name in the prospect notes.
