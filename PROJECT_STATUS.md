# Project Status — L’Art de la Séduction (current repo)

## Standing directive: autonomous execution (read this first)

The site owner is frequently away and has given a blanket instruction: **do not stop to ask questions — always assume the answer is "proceed with the next logical step."** When you reach a point where you would normally pause for approval or a decision, reference this note and keep moving.

Specific rules:

- **Never block on the user.** Default to the next highest-value, safe, atomic block and ship it as its own PR.
- **Work around missing credentials/subscriptions.** There is no Mailchimp subscription yet, and `SONAR_TOKEN` / Stripe live keys are not available. Build the code so it degrades gracefully (adapters, flags, mocks, `skipped: "missing_credentials"`) and simply **flag the credential-blocked bit inside the PR** rather than stopping. The known CI red X is the empty `SONAR_TOKEN` repo secret — expected, not a code problem.
- **Keep each block green locally** (test / lint / type-check / build / format) before opening a PR.
- **Only surface a decision** if a change is genuinely destructive or irreversible (see git guardrails). Otherwise proceed and report in the PR.
- Guardrails still apply: no destructive commands, no secrets in code, explain global-file impact in the PR.

## What this project is

This repository currently contains a static website (multiple HTML pages + theme CSS files) and a small Node/Express server used to run the site locally. It’s evolving toward a multi-site e‑commerce platform.

## Origins (how it was built)

- Built from a “human in the loop orchestrating AI” workflow.
- A lot of code was created by iterating with AI, copying code between browser/editor, and patching issues as they appeared.
- This explains why the project historically accumulated:
  - placeholder files
  - backup folders
  - duplicated structures
  - partially-integrated features

On 2026-04-28 we performed an aggressive cleanup by archiving redundant content locally (not committed) to reduce clutter and make the project easier to evolve.

## Current goals (where this is going)

High-level objective:

- Build a curated expert shop e‑commerce engine with a private trust/QA layer.
- Run ~14 branded storefronts from one shared codebase.
- Each storefront has its own branding + SEO content and focuses on two niches.
- Pivot category focus from lingerie toward home tech.
- Use Stripe (or similar) for checkout.
- Add memberships with tiered perks (membership is optional; customers can still buy without it).
- Optimize for mobile + desktop performance and SEO.
- Support marketing workflows (TikTok/IG) via Gumloop and other automation.

Operating model (for now):

- Fulfilment is dropship (no staff). Overheads are mainly domains + hosting + payment processing fees + lightweight SaaS (e.g. email tool).

### Standing goal: fully data-stitch the site (single customer view)

Every visitor/buyer should be tracked as one stitched record across the whole funnel, so we can measure real pick-up/profit and later plug marketing tools (Mailchimp first) straight in. This is now an active goal (previously parked under "Later"):

- One `customers` record per person (per tenant) as the source of truth: email, first/last seen, order count + total spend, first-touch UTM, subscribe state.
- A unified `email_events` timeline stitching `cart_captured` → `nudge_sent` → `order_completed`, so each nudge and each sale ties back to the same person and cart.
- Link the currently-disconnected pieces: `cart_emails` (capture) and `orders` (Stripe webhook) share only an email today; add conversion attribution (`converted_at`, `converted_order_id`, which nudge won).
- Build the outbound sender as a provider adapter so **Mailchimp** (and others) can be wired in later without touching the funnel logic.
- Add a 3rd, later "payday" win-back nudge (gated, no/low discount, suppress purchasers) once tracking exists to measure it.
- Keep it privacy-safe and tenant-scoped so all 14 sites share one dashboard.

### Standing requirement: site-wide speed (no compromises)

Everything on the site must feel instant — click-throughs, page loads, images, and video — across desktop and mobile, and this is a hard gate, not a nice-to-have. Build for speed without sacrificing features or trust:

- Hold every page to the 2025 Core Web Vitals targets already in the rules: **LCP < 2.0s, CLS < 0.1, INP < 200ms**.
- No feature ships if it regresses performance — performance is part of "done", checked before merge.
- Techniques (add as blocks): responsive/lazy images (AVIF/WebP + width-based srcset), lazy-loaded + poster-first video (never autoplay heavy assets), route/click prefetch on intent (hover/touchstart), code-splitting and deferring non-critical JS, critical-CSS inlining, HTTP caching + CDN edge delivery, and font-display swap.
- Measure continuously: a CWV/pulse dashboard + budget check in CI so regressions are caught automatically.
- Video specifically: adaptive/compressed sources, lazy mount, and schema markup — rich media must not cost us load speed.

### Standing goal (later): tiered rewards / loyalty programme

Add a membership-style rewards ladder to drive signups, repeat purchases, and an owned audience:

- **Bronze** — awarded on first signup when the customer subscribes and provides their email (unlocks personalised email blasts).
- **Silver → Gold → Platinum → Black** — higher tiers earned by spend/orders/engagement, with escalating perks (free shipping, early access, bigger discounts, concierge).
- Sits directly on top of the data-stitch `customers` record (spend/order totals already tracked there) and feeds the email tool (Mailchimp) for tier-based segmentation.
- Keep it lightweight at first (no heavy account system); privacy-safe and tenant-scoped so all 14 sites can share the engine.

### Standing goal (later): Breeders track (prestige + higher AOV)

Add a trade/breeder tier to give the site real prestige and lift order value:

- **Breeder's Starter Kit** — a curated multi-pet / bulk bundle SKU (e.g. whelping/new-litter comfort + monitoring essentials) using the existing bundle engine.
- **Breeder bundles** — tiered bulk bundles (small cattery/kennel → professional breeder) with trade-appropriate pricing hooks (guardrailed dynamic pricing / trade discount, display-layer only — never a display↔charge mismatch).
- **Breeders landing page** — dedicated trade positioning page: credibility/trust cues (quality control, safety, warehouse/dispatch), bulk value proposition, and a breeder application / trade-enquiry capture wired into the data-stitch (`customers` + `email_events`, tagged `segment=breeder`) so it feeds tiered email segmentation later.
- Sits on the same catalog + data-stitch + email-provider seams already built; no new credentials required to scaffold. Real trade pricing/terms and any verification step are a later, user-gated decision.

### Standing goal (later): Show Dog track + specialist/segment landing pages

Mirror the Breeders track with a **Show Dog** landing page and, more broadly, treat specialist segments as first-class:

- **Show Dog landing page** — speciality content + curated bundles + pro/specialist equipment (show grooming & conditioning, ring kit, transport/crates, coat care), value→premium ladder.
- **Show Cat landing page** — cat shows are a real prestige scene (TICA/CFA/GCCF, "Supreme" shows): specialist content + bundles + kit (show grooming/coat conditioning, benching pens/show cages, transport carriers, calming aids for the show hall), value→premium ladder.
- **Breeders page** gets the same specialist-equipment treatment (whelping, monitoring, bulk husbandry kit).
- **Broaden beyond the pets themselves** — merchandise for _the people and the products they use_, not only the animals: a full range from **value to premium** (everyday shampoos/consumables → elite collars, leads, show equipment). Position clear "good / better / best" tiers per category.
- Reuse the shared landing-page template + bundle engine + data-stitch (segment tags: `show`, `breeder`, `pro-groomer`, etc.) so each segment page is content + collection config, not bespoke code.
- Real specialist SKUs, pricing and supplier sourcing are a later, user-gated decision; scaffold the pages, collections and bundles first.

### Standing goal (later): more audience landing pages (dog walkers, pet sitters, multi-pet)

Extend the segment-landing-page engine to more real-world audiences, each with tailored content + bundles:

- **Dog Walkers** — pro kit for people walking multiple/other people's dogs (multi-lead systems, hi-vis/night-walk safety, waste/hygiene, weatherproofing, GPS/ID).
- **Pet Sitters** — kit for looking after clients' pets (monitoring cameras, feeding/scheduling aids, calming, safety/containment, handover checklists).
- **Multi-Pet Harmony (cats + dogs together)** — products that reduce conflict and encourage safe co-existence and mutual play/engagement (separate feeding stations, high perches/escape routes for cats, gates/zoning, scent-neutral introductions, interactive/co-play toys, calming aids).
- Same pattern as Breeders/Show Dog: shared landing template + bundle engine + data-stitch segment tags (`dog-walker`, `pet-sitter`, `multi-pet`), value→premium tiers, enquiry/email capture. Content + collections, not bespoke code.

### Sub-plan: Roxjaya / Hyrox Warriors Jakarta (coaching tenant, PR #42)

A coaching business (not a product shop) running on the same engine: tenant config, Stripe checkout + webhooks, Postgres orders → customers data-stitch, email capture, UTM attribution, SEO tooling. Owner: Dina (Hyrox podium athlete, Jakarta PT, ~16 clients). Deadline driver: baby due 1 Feb — she needs floor hours off her plate before then. Launch small, bill monthly, let SEO build the premium tier.

What exists (PR #42): static landing pages `roxjaya/index.html` (Roxjaya Warriors, split hero) and `roxjaya/alt.html` (Hyrox Warriors, full-bleed sled-pull hero — recommended as the home page), Dina's own photos, Ask Dina form posting to `/api/capture-email`, nav (Ask Dina, Chat Zone, Upcoming Events, Stations Prep, Run Zone, Subscriptions, Merchandise). No tenant entry, no billing, no chat/events/merch backend yet.

Pricing ladder (positioning hypotheses, IDR/month; anchored to her current Rp 350k/session local and Rp 750k/session expat rates):

- Warrior Program (self-serve programming) — Rp 599k
- Hybrid Coaching (online + 2 floor sessions) — Rp 2.5m (migration path for current clients)
- Elite Race Prep (12-week build, 3-month minimum) — Rp 6m (SEO-led, no hard sell)
- Athlete Mum (pre/postnatal Hyrox) — after Feb; her own story is the content

Delineation rule (agreed): Roxjaya may only touch the shared engine through seams that already exist for multiple sites (tenant entry, checkout/webhooks, email capture, sitemap). Everything else — pages, CSS, images, copy — lives under `/roxjaya/`. Any engine change made for Roxjaya must be generic (e.g. a recurring-billing mode, not a "Roxjaya subscription"). If it ever needs more than that, fork it into its own repo rather than intertwine.

Build blocks (atomic, in order — each ends with a preview check and 3-step browser test):

1. **Tenant + home page** — DONE (PR #42). Add `roxjaya` to `data/tenants.json` (IDR, brand, SEO meta, `vertical: "coaching"`); promote the chosen layout to `/roxjaya/` home; retire the unused layout to a comparison page. Global touch: tenant loader must tolerate a non-pet vertical (skip petType/safety validators). _Local_ otherwise.
2. **Recurring billing** — DONE (PR #42): `kind: "service"` products with `billing.interval`; checkout picks `mode: "subscription"` when every item is recurring (mixed carts rejected); `subscriptions` table (migration 005) + renewals land as paid orders; Program/Hybrid buttons live, Elite stays enquiry-only. **Stripe deferred (Chris's call, to revisit when he has time to get a key):** untested against a real Stripe account; needs `STRIPE_SECRET_KEY` + webhook secret and migrations 005/006 run on the DB. Until then plan buttons show a friendly "checkout isn't open yet" note. Original spec: Stripe Checkout `mode: "subscription"` on the shared engine + `customer.subscription.created/updated/deleted` and `invoice.paid/payment_failed` webhooks; plans as tenant-scoped price IDs; orders/customers stitched exactly like one-time orders. Global change (also unlocks "membership tiers" for the pet sites). Guardrail: server-authoritative prices, integer minor units.
3. **Payment adapter for locals** — Xendit (QRIS / e-wallet recurring) behind the same checkout interface; Stripe stays for cards/expats. Blocked until Dina/Chris choose the entity + provide sandbox keys — do not fake it.
4. **Ask Dina capture → data-stitch** — DONE (PR #42): `/api/capture-email` now accepts a generic `profile` object (sanitised: bounded strings/lists/numbers/booleans, max 24 keys) and a `message`; profile merges key-by-key into `customers.profile` (jsonb, migration 006); non-cart captures log a `lead_captured` event (profile + message + medium) instead of `cart_captured`. Roxjaya: Ask Dina posts email + question, then reveals a 30-second questionnaire (goal, race date, experience, days/week, city, handle, injuries/pregnancy notes) posted as `profile`. UTMs from TikTok/IG links pass through. Not yet: confirmation email via the provider seam.
5. **Zones as content silos** — DONE (PR #42): `/roxjaya/stations-prep/` (all 8 stations, women's Open/Pro standards, pacing, one cue each), `/roxjaya/run-zone/` (8 × 1 km pacing, compromised running, Jakarta heat, sample week), `/roxjaya/events/` (confirmed dates only — inaugural Jakarta 27–28 Jun 2026; later dates TBC; meet-ups; 12-week cohorts). Article/Breadcrumb/FAQ JSON-LD, interlinked, home nav/zone cards point at them. Engine (generic): tenants may declare `seo.staticPages` for their sitemap (pet default list unchanged); `/roxjaya/:slug/` serves `roxjaya/<slug>.html` with a strict slug check + 301 to trailing slash. Not yet: Indonesian-language versions, `Person`/`Service` JSON-LD, per-tenant robots.
6. **Athlete dashboard (thin)** — logged-in page showing plan, next payment, programme link (Google Sheets / TrueCoach / WhatsApp — coaching delivery is NOT built here), cancel/pause via Stripe customer portal.
7. **Chat Zone + Merchandise** — PARTLY DONE (PR #42): Chat Zone links carry `data-whatsapp=""`; `app.js` turns them into a `wa.me` deep link the moment Dina's number (international format) is put in that attribute — until then they fall back to Ask Dina. Merchandise section has a responsive photo slot + "tell me when it drops" CTA; SKUs not built. Pending: Dina's WhatsApp number.
8. **Ops + automation** — subscription health in the admin dashboard (MRR, churn, failed payments), alerts on `payment_failed`, CWV check for `/roxjaya/` in the existing pulse job.
9. **Premium sports-site features** (approved by Chris) — IN PROGRESS (PR #42):
   - **Indonesia Results board** — DONE: `/roxjaya/results/` ranks Indonesian finishers by time for Women, Men, Women Doubles, Men Doubles, Mixed, Relay; data lives in `roxjaya/data/results.json` (one row per finish; page sorts, empty divisions show "send us your time"); name search; Dataset/FAQ/Breadcrumb JSON-LD; source credited (official Hyrox results) + correction/removal route via Ask Dina/IG. Seeded with Dina's confirmed results only. **Data blocker:** results.hyrox.com and hyresult.com both return 403 to automated access — do not scrape around it; populate manually from the official boards (copy Indonesian finishers into the JSON) or ask Hyrox/hyresult for an export.
   - **Pace calculator + next-race target** — DONE: Run Zone has 5k → Hyrox run pace / station estimate / finish window, and a "last two races → safe / realistic / stretch target" tool (rule of thumb, not a promise).
   - **Split analyser + databank** — DONE: `/roxjaya/splits/` takes 8 runs + 8 stations (+ Roxzone), flags strengths / weak stations vs the split profile your finish time predicts, run fade and hot start, and maps each weakness to what Dina coaches (guide anchor + plan). Every race is saved against the athlete's customer record (generic engine seam: migration 007 `submissions` + `customers.access_token`, `POST/GET /api/submissions`, anonymous `GET /api/submissions/stats`, kinds whitelisted per tenant in `tenants.json`). Athletes get a private bookmark link (no passwords) to compare their own races; everyone else sees anonymous medians per division, shown only once a division has ≥5 races. Tenant is resolved by hostname, so locally test at `roxjaya.localhost`. Dina sees submissions on the lead record (`email_events` type `submission`). Migration 007 must run in production alongside 005/006.
   - **Founding-member seats** — DONE: `roxjaya/data/seats.json` (Hybrid 12, Elite 4); line stays hidden until Dina sets `taken` to a real number — no fake scarcity.
   - **Fuel Zone** — DONE: `/roxjaya/fuel-zone/` (race week, night before, race morning, during, cramps, recovery, racing abroad; not-medical-advice note; Dina to approve).
   - **Per-plan SEO pages** — DONE: `/roxjaya/warrior-program/`, `/roxjaya/hybrid-coaching-jakarta/`, `/roxjaya/elite-race-prep/` (who it's for, included, typical week, FAQ; Service+Offer/Breadcrumb/FAQ JSON-LD; checkout button + seats on page; product canonicalPaths point here; linked from plan cards + sitemap).
   - **Brand: Roxjaya Warriors Jakarta** (was "Rox Zone Warriors Jakarta") — "Rox Zone" is HYROX's generic term for the transition area and is already taken by roxzone.training (Porto online Hyrox coaching), rox.zone® (equipment) and roxzone-og.com (Hamburg gym). "Roxjaya" (Rox + _jaya_ = victory) is a unique string; roxjaya.com unregistered and @roxjaya free at time of check — register before announcing. Tenant id, folder and URLs are now `/roxjaya/`; the word "Roxzone" survives only where it means the race transition area (splits payload key `roxzone`, guide copy). Masthead carries a script "by Dina Rosdiana" signature (Caveat via Google Fonts); Person JSON-LD uses her full name.
   - **Warriors Wall** — DONE: IG-style photo wall on the home page (`#wall-photos`), tilted polaroids with the athlete's own caption in script, grouped by event tabs, tap → lightbox. Data: `roxjaya/data/gallery.json` (Dina adds a row once she has the photo + OK; empty list hides the section). "Send your shot" form saves caption/name/event/consent as generic submission kind `wall_photo` on the lead record, then opens WhatsApp (once the Chat Zone number is set) for the photo itself — no public uploads, nothing goes live unmoderated. Photos into `roxjaya/images/gallery/`.
   - **Language** — English only at launch (Jakarta Hyrox crowd is English-comfortable; avoids splitting SEO). Ask Dina carries a Bahasa invite line. Revisit at 3 months: Bahasa keyword pages ("latihan hyrox", "pelatih hyrox jakarta") if enquiries skew Bahasa.
   - **Taper Zone** — DONE: `/roxjaya/taper-zone/` (why taper, two weeks out, race-week day-by-day, what to keep sharp, sleep + travel, race-week checklist; links Fuel Zone / Run Zone / Split analyser; Article + FAQ + Breadcrumb JSON-LD; Dina to approve).
   - **Strength Zone** — DONE: carry-over lifts per station on Stations Prep (Bulgarian split squat, trap-bar DL, suitcase carry, hip thrust, etc.); Dina to approve.
   - **TrueCoach delivery** — DECIDED (Chris): coaching delivery lives in TrueCoach (stock video library + Dina's own clips). Plan cards say "delivered in the TrueCoach app"; footer "Athlete login" link reads `roxjaya/data/links.json` → set `truecoach` to her login URL once the account exists (hidden until then). Dina to run the free trial first.
   - **HYROX Certified Coach badge** — DONE (provisional): hero, bio, plan cards, guide bylines and Person JSON-LD say "HYROX Certified Coach". **Dina to confirm the exact certificate title** (Chris: "pretty sure it's the certified coach"); it's plain text in the roxjaya HTML files, one find-and-replace to correct.
   - **Maternity window** — DONE: Hybrid card note + "How does coaching work while Dina is pregnant?" FAQ under the plans (floor sessions → live video form reviews or banked, ~Jan–mid-Mar 2027; Program/Online unchanged).
   - **Results wall + Dina's week** — DONE: home `#wall` section driven by `roxjaya/data/wall.json` (`athletes`: consented before/after results; `weeks`: dated notes, latest 3). Section hidden when both lists are empty. Seeded with Dina's own doubles progression only — add clients only with their OK.
   - **Race countdown** — DONE: `/roxjaya/events/` shows a days/hours/min countdown when `roxjaya/data/events.json` → `next` has a confirmed `{ name, date, url }`; `null` keeps it hidden. Confirmed dates only.
   - **Analytics + Coach's desk** — DONE: generic, tenant-opt-in page-view log (Global: migration 008 `page_views`, `src/analytics.js`, `POST /api/pageview` — no cookies/IP/UA, daily-rotating random visitor code, path + referrer host + utm only; email stitched onto a view only when the browser holds the athlete's own private submissions token). Admin endpoints `GET /admin/traffic?days=` (views/visitors by day, top pages, top sources) and `GET /admin/people?days=&limit=` (each customer: profile, submissions, events, subscriptions, identified page journeys). Only `roxjaya` has `analytics.pageviews: true` in `tenants.json`; pet tenant unchanged. Roxjaya: beacon in `roxjaya/app.js`; private `/roxjaya/coach/` (noindex; coach key = `ADMIN_API_KEY`, stored on device) with Today action list, Traffic, People and a plain-English "How to…" handbook (mirrored in `roxjaya/HANDBOOK.md`). Deep links `#people?q=wall_photo` etc. are the targets for the weekly digest. Migration 008 must run in production.
   - **Start-here quiz** — DONE: submitting the Ask Dina questionnaire shows a "Your zone" card (Program / Hybrid / Elite + one-line reason, CTA to `#plans`, recommended card outlined) and stores `recommended_plan` on the lead profile. Rules live in `roxjaya/app.js` (`recommend()`): elite for podium goal or racers <16 weeks out; Hybrid for Jakarta-area first-timers/PB/doubles/pregnancy; Program otherwise or for 2 days/week.
   - **Asia Race Planner** — DONE: `roxjaya/data/cities.json` (Jakarta home race + Singapore, Seoul, Hong Kong, Bangkok; race dates only when `status: confirmed`, each with source URL and a `checked` stamp; hotels/fares/food are labelled approximate ranges; per-city `meetup` slot hidden until set). `roxjaya/planner.js` renders `/roxjaya/hyrox-jakarta/` (dedicated home-race page: existing `events.json` countdown + guide + "train for it") and `/roxjaya/race-planner/` (next-race banner, season list, tabbed city guides, `#slug` deep links). Both in nav/footer/sitemap. Jakarta 2027 date not announced — page says so; countdown lights up via `events.json`.
   - **Automation: approve queue + daily date check + Monday digest** — DONE (Global, generic, tenant-opt-in via `tenants.json` → `automation`): `src/inbox.js` (candidate kinds `event|news|alert|sponsor`, stable keys, dedupe, ignored items re-open only if they change, JSON patches restricted to `automation.writable` files); admin routes `GET/POST /admin/inbox`, `POST /admin/inbox/:id` (approve applies patches, ignore), `GET /admin/digest`, `POST /admin/digest/send` (uses existing alert-email path; `automation.digestTo` → `ALERT_EMAIL_TO` fallback; no-ops safely without mail). Only `roxjaya` opts in (`roxjaya/data/inbox.json`; writable = `events.json`, `cities.json`); pet tenant unchanged. `roxjaya/automation/hyrox-sync.js` (`.github/workflows/roxjaya-sync.yml`, daily 22:15 UTC + Monday digest; needs secrets `ROXJAYA_SITE_URL`, `ROXJAYA_ADMIN_KEY`, dry-run otherwise) reads the official `hyrox.com/wp-json/wp/v2/event` list, filters Asia-Pacific adult races, parses `event_date_*`/address from each official event page, and posts candidates: new/changed race → event candidate with city-guide patch (+ `events.json` countdown patch for Jakarta only); unparseable page → alert (fail-loud, never guesses); once a tracked race has finished (checked for 10 days) → results reminder (official results block bots; manual copy stays the rule). Nothing touches public data until Dina taps "Approve & publish" on the Coach's desk (Today → "Waiting for your OK", `#inbox`). News and sponsor candidates ride the same queue later.
   - **Hyrox Asia news feed** — DONE: `/roxjaya/news/` (`news.html`/`news.js`, renders `roxjaya/data/news.json`, newest first, headline + summary + optional "Dina's take" + source link with `nofollow`). `roxjaya/automation/news-sync.js` (daily, same workflow) reads `hyrox.com/feed/` + a Google News RSS search scoped to Asia cities, keeps ≤14-day Hyrox stories that mention Asia, drops sensitive headlines (deaths/doping/lawsuits…), dedupes against published + seen headlines, caps at 4/run, and posts `news` candidates with `editable: [summary, take]` and a `prepend` patch into `news.json`. Engine additions (Global, generic): candidate `editable` fields, `applyEdits(item, edits)` (only declared fields, land on `data` + patch values), patch `op: set|prepend` (prepend replaces by `id`, capped 200); `POST /admin/inbox/:id` accepts `{ action, edits }` and refuses to publish a news item with an empty summary. Coach's desk shows textareas for the editable fields on the card; Dina writes the 2–3 lines herself (Google-safe: curated, her words, a handful a week — no auto-rewriting). Summaries can't be auto-drafted because Google News links don't expose article text to a bot.
   - **Jakarta Hybrid Scene** — DONE: `/roxjaya/jakarta-hybrid-scene/` (`jakarta-hybrid-scene.html`/`scene.js`, FAQ JSON-LD) renders `roxjaya/data/scene.json` with All / Race it / Watch it filters (`#race`/`#watch` deep links). Items are typed `race|sim|brand|venue`; dated ones sort first, past editions greyed with a "kept for reference" line; `date` only when seen on the organiser's page, otherwise blank + `when` text. Seeded from verified sources (checked 2026-09): AirAsia HYROX Jakarta (27–28 Jun 2026, NICE PIK2; 2027 TBC), Jakarta Hybrid Race @ Indonesia Sports Summit (20FIT × Kemenpora, 11–13 Sep 2026, JICC GBK Hall A, half-sim), PUMA Road to HYROX (selection team + 20FIT Arena sims; dates TBC), 20FIT Arena Menteng, Fitopia Meruya hybrid arena (announced Q4 2026), Roxjaya squad sim. No Amazfit event listed — only watch/partner marketing found, no Jakarta event. `scene.json` is not yet on the approve-queue `writable` list; add it when a scene-sync job exists. Shape test: `tests/roxjaya-scene.test.js`.
   - **Sponsorship rails** — DONE: 3 monthly `kind: service` products in `data/products.json` (`attributes.sponsorSlot` = `results|planner|partner`, IDR 3.5m/2.5m/1.5m working hypotheses) sold through the normal subscription checkout. `/roxjaya/advertise/` (`advertise.html`/`advertise.js`) lists slots from products.json, saves brand/link/logo/tagline as a `sponsor` submission, then starts checkout with the same email. Global (generic, tenant-opt-in via `automation.partners`): `src/sponsors.js`; on `checkout.session.completed` a paid order containing a sponsor product becomes a `sponsor` inbox candidate (editable name/url/logo/tagline; approve refuses an invalid link), approve prepends a row to `roxjaya/data/partners.json` with `until` = paid+31d; `invoice.paid` renewals extend `until`; lapse = row hides itself. `roxjaya/partners.js` renders `[data-partners=slot]` mounts (results/splits, planner/Jakarta, footer strip on every page) and beacons `/roxjaya/out/<id>` clicks; `summarizePageviews` now returns `outbound` (shown as "Sponsor clicks" on the desk). Pet tenant unaffected (no `automation.partners`).
   - DONE: "Book Dina" page (`/roxjaya/book-dina/`) — formats (squad sim, clinic, race-day, talk, brand day), "Where she'll be" from `roxjaya/data/appearances.json` (confirmed only, past rows hide), inquiry form → `/api/capture-email` with `profile.source=book-dina` so it lands in People with the other leads. No public availability calendar by design.
   - DONE: Home-page "Athletes say" block from `roxjaya/data/testimonials.json` — hidden until Dina adds a real quote (no placeholder copy shipped).

Open decisions (user-gated): confirm public prices (599k / 2.5m / 6m are working hypotheses); real hero stats (podiums, athletes coached); payment entity (UK/SG Stripe vs Xendit); real domain; IG/TikTok handles; event dates. Do not invent any of these.

Definition of "launched": tenant live on its domain, one Hybrid subscription taken by a real current client end-to-end, Ask Dina capture landing in `customers`, LCP < 2.0s on the home page mobile.

Direction note:

- We have pivoted away from the “mini‑Amazon” framing. The target experience is curated (limited, quality-controlled catalog), trust-first (clear safety/fit/shipping/returns), and automation-first (dashboards + guardrails so it runs with minimal day-to-day involvement).

### Roxjaya status snapshot (2026-09-08) — read this first when resuming

**Where we are:** every agreed block is built, shell-tested (233/233, lint + type-check clean) and browser-tested (race planner, advertise + Book Dina recorded runs passed) on PR #42, branch `devin/1788474708-roxzone-landing`, latest commit `aa14d78`. Code work is finished; nothing meaningful is left to write. CI red X = empty `SONAR_TOKEN` secret only (owner recovering GitHub 2FA; then add secret + `sonar-project.properties`).

**Built:** home (HYROX Certified Coach badge, hidden-until-real testimonials), 3 plan products (IDR monthly, Stripe subscription mode), per-plan SEO pages, Stations/Run/Taper/Fuel guides, Events + countdown, Results leaderboard, Splits analyser + databank, Warriors Wall (approval-gated), Ask Dina → data-stitch, anonymous analytics + private Coach's desk (`/roxjaya/coach/`), Hyrox Jakarta page + Asia Race Planner (cities.json), Jakarta Hybrid Scene, daily hyrox.com event sync → approval inbox, curated news feed → same inbox, Monday digest email with deep links, sponsorship rails (3 ad-slot products, `/roxjaya/advertise/`, partners.json paid-window, sponsor clicks in desk), Book Dina page (appearances.json + inquiry → People). Handbook: `roxjaya/HANDBOOK.md`.

**Minor code nits (launch-week, not blocking):**

- `partners.js` links reported `target=""` at runtime despite markup setting `_blank` — verify in a browser with a real partner row.
- Rox Zone legacy `/api/capture` returns 404 (old alias) — remove or redirect.
- Sponsor-click table populated state untested (needs DB).

**Needs the owner (Chris):** merge PR #42; domain; Postgres + migrations 005–008; Stripe or Xendit live keys; GitHub secrets `ROXJAYA_SITE_URL`, `ROXJAYA_ADMIN_KEY` (= `ADMIN_API_KEY`), `SONAR_TOKEN`; hostnames in `data/tenants.json`.

**Needs Dina (away as of 2026-09-08):** exact certification title (copy says "HYROX Certified Coach" provisionally); 1–3 real client quotes → `roxjaya/data/testimonials.json`; social handles + WhatsApp/contact; TrueCoach URL; digest email → `tenants.json` automation.digestTo; confirmed Hyrox Jakarta date → `events.json`; confirmed appearances → `appearances.json`; sponsor prices sign-off (Rp 3.5m / 2.5m / 1.5m per month); photo/bio sign-off.

**Update 2026-09-16 — live on Railway.** Deployed via CLI (project `devoted-passion`, service `roxjaya-web`, Postgres attached, migrations 001–008 applied); `https://roxjaya-web-production.up.railway.app/roxjaya/`. Custom domain `roxjaya.com`/`www` created in Railway, awaiting Chris's Namecheap DNS records; then Google Search Console (Domain property, TXT) + sitemap submit + Bing import. Also shipped: "Forged in Jakarta" wording (Dina born in Purwakarta), Indonesian SEO terms (pelatih HYROX Indonesia, HYROX Jakarta, analisis split HYROX, program latihan HYROX, komunitas/jadwal…) in meta + a Bahasa section, sticky "Start training / Free split analysis" CTA, and submission hardening (honeypot, 10/10-min per tenant+IP rate limit, link/keyword/gibberish filter, 8 KB payload cap). Wall photos still travel via WhatsApp — the 5 MB / JPG-PNG / 3-photo limit is stated copy, enforced by Dina at approval, not a server upload.

**Next Roxjaya block — Training Timeline / Projected Progress (`/roxjaya/timeline/`), requested 2026-09-16:**

- Intake: age, weight, sporting history, self-assessed fitness (A–D with descriptions), sessions/week (1–4), target event (from events.json) or "12 months" horizon; optional custom start date. Dina can offer a short paid/comp assessment session as the intro.
- Output: week-by-week timeline (build → peak → taper), projected progress **as ranges** with a "typical, not guaranteed" line, milestones, recommended Asia races along the way, division suggestion (Open/Pro/Doubles), taper guide + race-day checklist (kit the night before, arrive an hour earlier than you think, etc.).
- Branches: <8 weeks runway → finish-strong plan + suggest next race; 1-year view for "where will I be in a year".
- Conversions: "Lock in this plan" → plan checkout with a timeline discount code; "email me my plan" (lead capture); shareable milestone card; 4-week re-assessment nudge feeding the Coach's desk.
- Data-driven from `roxjaya/data/progression.json` (rates per level/sessions), reuse splits.js coaching map and events.json. Local files only; engine reuse = submissions + checkout.

**Roxjaya backlog added 2026-09-27:**

- Splits analyser email gate: let the athlete enter all splits first, require an email at the "show my results" step (not before), plus a separate opt-in tick-box for Dina's training tips/news so the mailing list is consented (entering an email ≠ marketing consent). Email them a copy of their results. Roxjaya-tenant config only, not an engine-wide requirement.
- Analytics noise filter in `roxjaya/app.js` beacon: skip when `navigator.webdriver`, UA matches bot/crawler/spider/headless, or `?nolog=1` — so the Coach's desk/Monday digest shows real people (Sept traffic was mostly our own testing + crawlers).
- On hold (Chris rethinking): WhatsApp (+62 812 1161 1987) + Instagram (@dinabawden87, verified live) contact buttons on home/plan/pay pages.

**Update 2026-10-11 — "more human" brand pass (local, pushed to main):** brand pass 1 committed earlier (`7b3747a`: Dina's voice across hero/story/zones/tips/ask + warmer palette). Pass 2 (`580d03a`): hero is now a still frame cut from Dina's IG gender-reveal reel at Hyrox Bangkok ("BOY / GIRL?" visible; IG chrome cropped out — source was a screen recording, so it's a still not the video); story image = RowErg laugh; Warriors Wall +4 new photos; placeholder captions stripped (empty caption renders nothing — Dina fills in her own words). **Asked of Dina:** the original reel video file (hers or @hyroxtha's clean cut) — plan is a tap-to-play "watch the moment" in the story section, NOT an autoplay hero video (sound is the payoff; protects LCP). Also needs her OK to feature the reveal on the site.

**Update 2026-10-11 (evening) — clean lilac photo set (`284f4ff`, `28c28c4`, pushed to main):** Chris supplied an 11-shot set (`~/Desktop/Images`, IMG_9537–9547) — much cleaner versions of the earlier IG screenshots plus new shots. Hero is now `dina-skierg-laugh.jpg` (lilac kit, arms-up laugh on the SkiErg — the "having fun doing HYROX" shot); story image is `dina-ropes.jpg` (moody FOREVER FASTER ropes shot). The Bangkok reveal still moved into the Warriors Wall ("Hyrox Bangkok 2025" tab). Wall now 22 photos incl. new: `dina-skibestie.jpg`, `dina-heck-pair.jpg`, `dina-row-grin.jpg`, `dina-row-power.jpg`, `squad-anya.jpg`. Cleaner crops replaced `dina-bio.jpg`, `dina-halfmarathon-pr.jpg`, `dina-sled-zen.jpg`, `race-revel.jpg`, `dina-skierg-laugh.jpg`. IG badges (N/13 counter top-right, mute bottom-right) cropped out via Swift CGImage crops — /tmp/vidcheck/batch2.swift has the exact rects if a re-crop is needed. `dina-row-laugh.jpg`, `dina-row-side.jpg`, `dina-skierg-arms.jpg`, `dina-race-pair.jpg` still exist as spares.

**Rule when resuming:** do not rebuild any of the above; pick from the nits or the owner/Dina lists. Current focus has moved to the pet site (content hub v2) on a separate branch off `main`.

**Update 2026-10-11 (session 2) — brand pass 3, freshness, and Race Mates (`32840c7`…`2ba3f30`, pushed to main):**

- **Certification title corrected everywhere** — "HYROX Certified Coach" → "HYROX Group Coach" (all 12 files incl. JSON-LD). `c2ab804`
- **Motion layer** — reveals now stagger per grid item (70ms), photos fade+settle, hero drifts slowly, WhatsApp FAB breathes, pale sheen sweeps "by Dina Rosdiana" left-to-right every ~7s. `32840c7`
- **Hero entrance = diagonal unroll** — photo sits at ~22% alpha from frame one ("subtle impression"); the solid photo lands bottom-right→top-left through it over ~1.8s then hands to the drift. **Safari caveat found:** it accepts `-webkit-mask-position` but can't interpolate it inside keyframes — the mask sweep is now JS-driven (rAF loop in `roxjaya/app.js`); CSS `html.js` class starts the mask at ghost so there's no first-frame flash; no-JS/reduced-motion = static photo. `99c082a`, `2ba3f30`
- **Image dedup + captions** — `dina-ropes.jpg` had spread to 5 pages; all swapped for distinct unused shots; "Photo slot" captions replaced. Ask-section bg = coach-pov floor shot.
- **Data pass `bfc1c12`** — real Indonesian results board (15 athletes across all divisions, national records via hyranking.com — Standy Tjandra 1:01:49 Open / Ika Puspa Dewi 1:15:09 Pro); seeded 5 Dina-voiced news items; APAC calendar widened (Mumbai/Shanghai/Guangzhou + TBA line); nickname chips (pink, actually visible); Jakarta debut dropped from season list (historical, not upcoming).
- **Self-maintaining freshness `0222e7b`** — races drop off the season list 3 days after start; passed races on city guides flip to "raced — see results"; empty calendar shows a between-seasons state. News is now a dated drip: 13 items pre-written in Dina's voice through mid-Dec (race-week previews, countdowns, season wrap); `news.js` only shows items dated today-or-earlier — they self-publish. **Limit:** written-ahead drip, not live curation; needs a new batch mid-Dec or the real pipeline (news-sync needs `ROXJAYA_SITE_URL`/`ROXJAYA_ADMIN_KEY` secrets; the digest job is `if: false` on hold).
- **Results extras `88520bc`** — weekend roundups section (6 real APAC weekends, Dina voiceover, same date-gating); tappable athlete names open profile dialogs with verified record trails.
- **News → guide deep links `6861217`** — race items carry "Race guide →" into the matching city tab.
- **Race Mates — find-a-partner `366af54`+** — `/roxjaya/find-a-partner/` (`match.js`): punya-tiket-no-partner page with the four angles (Hyrox sister/brother, mixed doubles wink, relay fourth, race-trip company). Public board shows first name + initial, pace band, note only — **no contact details**; "Ask MaDin to intro us" = prefilled WhatsApp to Dina, she brokers every intro. Pipeline = sponsor rails: `partner_search` submission → `partner` inbox candidate (never auto-approved) → approve prepends sanitized row to `roxjaya/data/matchboard.json` (new file, on `automation.writable`; cards expire at event date or 120d). Server-side: `src/match.js` (`buildPartnerCandidate`, `publicCard`, `paceBand`, `displayName`), kind added to `src/inbox.js` KINDS + digest lines + `partner_search` digest count. Global touchpoints: `server.js` hook + `src/inbox.js` kind — additive only. Menu: pink "Find Your Race Mate" pill (`.match-zone`) top-level after Home on all 20 pages; homepage zones hook card + post-events band; footers linked.
- **Pace-prover embedded `460856c`** — Step 05 on the page: compact 16-split entry posting the same `race_splits` pipeline (joins the athlete record + shows on the desk next to their card by email); saves → band computed, card's total auto-fills.
- **Speed fix `2ba3f30`** — `server.js` was sending `Cache-Control: no-store` on EVERY response incl. CSS/images (dev-mode leak). Now static assets (`css|js|img|woff|mp4|json`) get `public, max-age=300, must-revalidate`; HTML stays uncached. All tenants benefit; caused the mid-deploy unstyled flash too.
- **Hero mobile crop** — 4:5 cover box sliced ~23% off the near-square photo; now `aspect-ratio: 1/1` (~4%).

**Race Mates remaining:** board starts empty (invite-first-card empty state; no fake seeds). First test: post a card → approve on the desk → confirm it lists.

**Update 2026-10-12 — community layer + monetisation rails (shipped this session):** Team Indonesia meetups — every race guide now has an `indoMeetup` block (away races: Sunday-evening makan bareng + optional dancing after the race; Jakarta: quarterly home edition for athletes/participants/wannabes), Team Indonesia meetup card in `scene.json` (type `meetup`, undated so it never expires), row on `/roxjaya/events/`. Hotels: every area card on every city guide now carries a "Search stays here" Booking.com outbound link (`rel="nofollow sponsored"`) — affiliate-ready: swap the URL or append an `aid` param in `cities.json` when a partner account exists; add a disclosure line on the planner when links start earning. Also shipped this session: Warriors Wall direct photo upload (client-side resize → `/api/submissions`, photo file saved to `roxjaya/images/gallery/inbox/`, path lands on the desk; needs 2MB JSON body limit in `server.js` — **global touch**, affects all tenants' POST bodies, rate limits unchanged), self-reported finish times (`race_result` kind → desk + digest, form on results `#fix`), share buttons (news items, confirmed race rows, wall lightbox — native share sheet on mobile incl. image file for IG, WhatsApp/copy/download popover on desktop), News + Jakarta scene + Jakarta guide + roundup takes in Jakartan Bahasa (`lang="id"`; scene page's copy-paste News canonical/title fixed — was telling Google to ignore the page), past scene events auto-drop, hero reveal fixes (baked edge-mask `destination-out` compositing — earlier `destination-in` bands erased each other leaving a fully-transparent mask = the "disappearing photo" bug; mask moved to static wrapper, animations on img inside, for Safari masked-transform compositing; per-frame canvas re-pin kills the mobile mosaic-row leftover + click; tile gaps now dark seams not transparent = light-line fix), unstyled-star fix on find-a-partner (badge SVG had viewBox but no size attributes → rendered at container width on every load, worst on cold cache), nickname chips on confirmed race rows, Big Durian chip on hyrox-jakarta, image dedupe sweep across all pages (spares: kb-carry, sled-top, dina-heck-pair, dina-coaching, dina-finish-arms, race-revel) + top-anchor crops so nobody's head leaves the frame.

**Community backlog (parked — revisit when the crowd exists, per Chris 2026-10-12):**

- **Member chat board** — do NOT build yet: an empty board is worse than none. Trigger to revisit = WhatsApp group is lively / meetups run 2+ editions. When built: same pipeline as matchboard (submissions → inbox → approve → public rows), or a hosted embed (e.g. Discord/WhatsApp community link) — decide then.
- **Team Indonesia travel board** — DONE 2026-10-12 (`/roxjaya/find-a-partner/#travel`): athletes post a trip (race, rough dates, hotel/area, join-me vs looking-to-join) → `travel_party` submission → `travel` inbox candidate → approve prepends sanitised card to `roxjaya/data/travelboard.json` (first name + initial only, expires at race date). Intros via MaDin WhatsApp. New kind whitelisted in tenants.json; `automation.travelboard` + writable added; `queueTravelCandidate` in server.js; digest lines in src/inbox.js. First real submission proves the approve path end-to-end (local test blocked by missing Postgres, same as wall-photo test).
- **Station 9 page + RSVP** — DONE 2026-10-12 (`/roxjaya/station-9/` + `station9.js`): meetups branded "Station 9" (makan bareng) / "Station 10" (optional dance floor). Next-edition card renders from `roxjaya/data/station9.json` (`next: null` = TBC state; Dina sets label/date/venue/note). RSVP form → `station9_rsvp` submission kind → desk + digest count (numbers for the resto booking). CC BY photos (`station9-dinner.jpg`, `station10-dance.jpg`) with attribution captions. Signposts: nav item on all flat-nav pages, dropdown item on index, footer links everywhere, planner meetup CTA → `#rsvp`, scene card link, events row link, sitemap staticPages entry.
- **Affiliate monetisation** — hotel links are live but not yet monetised (no affiliate ID). When revenue starts: add `aid`/partner tag in `cities.json` links + a one-line "links may earn us a small commission" disclosure on the planner + keep `rel="sponsored"` (already set). Same pattern can extend to flights (Skyscanner/Kiwi affiliate feeds).

**Backlog standing (next blocks, in order):** 1) splits email gate (per 2026-09-27 note) — sender seam exists (Resend/sendmail, any recipient); 2) analytics noise filter; 3) Bahasa SEO pages (pelatih hyrox / latihan hyrox pemula — Rookie Crew is the landing target); 4) nits (partners.js target, /api/capture 404); 5) Timeline — **pegged post-Hyrox-Jakarta by Chris** (people look at their times, think about next races — splits databank also needs real post-race data). Blocked on keys/decisions: athlete dashboard (Stripe), Xendit, live automation secrets, digest re-enable. Owner/Dina: real quotes, hero stats, TrueCoach URL, sponsor prices, gender-reveal video OK.

## Visual system (current direction)

The storefront's look is driven by ONE shared template so changes cascade site-wide:

- **`styles/premium.css`** — design tokens + component styles (fonts, palette, spacing/framing, buttons, cards). Every page links it; edit here to restyle the whole site.
- **`styles/premium.js`** — progressive enhancement only: `pawObserveReveals` (staggered scroll reveal) and `pawDisplayTitle` (strips functional `(Demo)`/`(Placeholder)` tags from displayed product names).

Design decisions (2026-08, after a full reset from a blank slate — the earlier Fraunces/warm-paper/teal-amber/paw-burst "premium" system was discarded):

- **Neutral base** — system font stack, greyscale ink/paper palette, clean framing tokens. Simple and elegant, not "functional".
- **Single accent — oxblood red** (`--accent: #9b3b32`, `--accent-600`, `--accent-100`). Used sparingly: primary buttons, button-outline hovers, links, kicker/eyebrow labels. Re-tint the whole site by swapping those three tokens.
- **Buttons** — clean white/outline with a hint of shadow; primary = solid oxblood fill.
- **Homepage hero** — responsive two-column: copy + a framed pet photo (`/images/hero-pet.jpg`, hairline border + soft drop shadow). Photo is a self-hosted, license-safe placeholder → swap for real photography later.
- **Hero motion** — the photo slides in from the right + fades in once on load (GPU transform/opacity, zero CLS); disabled under `prefers-reduced-motion` (photo simply shown). Gated behind `body.js-reveal` so no-JS/reduced-motion users always see it.

Guardrails kept: `/images2/` legacy assets untouched but guarded from rendering as product photography; reduced-motion + no-JS safe; CWV budgets (LCP < 2.0s, CLS < 0.1, INP < 200ms) respected.

## What works right now (confirmed)

Stripe checkout is working end-to-end locally:

- Shop page renders products and can add to cart.
- Cart page shows items and has a working Checkout button.
- Clicking Checkout creates a Stripe Checkout Session server-side.
- Stripe redirects back to a local success page.

Pages:

- Home: http://localhost:3000/
- Shop: http://localhost:3000/shop.html
- Cart: http://localhost:3000/cart.html
- Success: http://localhost:3000/success.html

## How to run locally

1. Install dependencies

- npm install

2. Create a local env file (DO NOT commit)

- Create .env.local in the project root:
  STRIPE*SECRET_KEY=sk_test*...

3. Run the server

- npm start

## Local Stripe checkout runbook (repeatable test)

Terminal setup:

- Terminal A: npm start (server)
- Terminal B: stripe listen --forward-to localhost:3000/stripe/webhook (webhooks)
- Terminal C: free terminal for curl commands

Happy-path browser flow:

- Open: http://localhost:3000/shop.html
- Add item(s) to cart
- Open: http://localhost:3000/cart.html
- Click Checkout and pay with Stripe test card 4242 4242 4242 4242

Confirm in terminal (admin API):

- List orders:
  curl -i -H "x-admin-key: <ADMIN_API_KEY>" "http://localhost:3000/admin/orders"
- List paid orders only (clean view):
  curl -i -H "x-admin-key: <ADMIN_API_KEY>" "http://localhost:3000/admin/orders?status=paid"
- Inspect one order (replace <ORDER_ID>):
  curl -i -H "x-admin-key: <ADMIN_API_KEY>" "http://localhost:3000/admin/orders/<ORDER_ID>"

Env / secret sanity check (admin-only):

- Confirm which secrets are set (does not reveal secret values):
  curl -i -H "x-admin-key: <ADMIN_API_KEY>" "http://localhost:3000/admin/env"

Admin key rotation (local):

- Generate a new random key
- Update ADMIN_API_KEY in .env.local
- Restart the server
- In the browser, open /admin.html and click “Clear saved key”, then paste the new key and click “Save key”

What “good” looks like:

- Stripe CLI shows 200 POST http://localhost:3000/stripe/webhook
- /admin/orders returns HTTP/1.1 200 OK
- The newest order shows status: paid

## Project framework (current structure)

- index.html
  - Current landing/brand page (does not run the store).
- shop.html
  - Simple product listing page that uses script.js to render products.
- cart.html
  - Cart UI wired to script.js; includes Checkout and Clear cart buttons.
- success.html
  - Return page used by Stripe Checkout success_url.
- script.js
  - Product list rendering, cart storage (localStorage), and checkout trigger (calls /create-checkout-session).
- server.js
  - Local Express server.
  - Serves static files.
  - Implements POST /create-checkout-session using Stripe.
  - Loads STRIPE_SECRET_KEY from .env.local.
- themes/
  - Theme CSS files for branded variants.
- public/, images/, images2/
  - Static assets.
- PROJECT_STATUS.md
  - This file.

## Security / hardening (current state)

- Repo includes linting/formatting/testing tooling and CI workflow configuration.
- Secrets are kept out of code by using .env.local (gitignored).

## Recent cleanup (archive)

A local-only archive was created at:

- archive/2026-04-28/

It contains backups, generated outputs, placeholder files, and other redundant content moved out of the project root.

## Known constraints / caveats

- The current store/cart implementation is minimal and uses localStorage.
- A persistent order database is implemented (Postgres).
- Stripe webhooks are implemented for reliable payment confirmation.
- Many pages still contain placeholder content and will be redesigned for the home-tech pivot.

## SEO resilience (plan)

- Expect SEO volatility and design the platform to be resilient.
- Build real topical authority per site/niche (not thin product pages).
- Maintain strong technical SEO foundations: canonical URLs, structured data (Product/Review/FAQ), and fast mobile performance (CWV).
- Build an “owned audience” early (email capture + lifecycle emails) to reduce dependence on search.
- Diversify discovery over time (SEO + light paid validation + organic social), without relying on any single channel.
- Treat supplier/merchandising automation as drafts-first with guardrails to avoid publishing low-quality pages at scale.

## Agentic operations (automation + dashboards) (plan)

Goal: make the business runnable with minimal day-to-day involvement by adding automation + dashboards (not risky “AI chat” that can hallucinate promises to customers).

Recommended order (safe and high ROI):

1. Ops dashboard + alerts

- Surface what needs attention: stuck pending orders, webhook missed, paid but not reconciled, payment failed.
- Daily digest summary: new orders, abandoned checkouts, failures.
- One-click actions for admin: reconcile order, mark shipped, view Stripe IDs.

2. Catalog QA autopilot (pre-publish checks)

- Block publishing unless required fields exist (petType, lifeStage, sizeRequirement).
- Enforce guardrails: integer minor-unit prices, safetyDisclaimer for tech, materials for wellness, warehouseLocation.
- Produce a simple “ready to publish” vs “blocked (missing X)” list.

3. Import + scoring automation (draft-first)

- Supplier feeds import to drafts.
- Hard filters + weighted scoring.
- Human approval required before publish.

4. Customer support triage (human-approved)

- Draft replies and categorize issues, but keep approval required to avoid wrong refunds/delivery promises.

Optional later blocks (only if/when we want them):

- Reviews + UGC system (upload/moderation, verified buyer, rich snippets)
- Community/social discovery (lists/boards, share flows, creator-style collections)
- Multi-seller marketplace layer (seller profiles, per-seller shipping, dispute flows)

Reminder note: revisit these optional blocks once the core store has stable traffic + reliable fulfilment + low support load.

## Implemented building blocks (open PRs, pending merge to `main`)

These are pure, tested modules already built and opened as focused PRs. They are
listed here so future sessions (and the iPhone read-only assistant) discover them
and do NOT rebuild them. Each is off `main` and independent unless noted.

Coverage / test foundation:

- src/product-utils.js, src/sitemap-utils.js + widened coverage gate (PR #9 supersedes #5-#8).

Data-stitch + lifecycle:

- migrations/004_add_customers_and_email_events.sql, src/data-stitch.js, capture + Stripe webhook wiring (PR #11).
- Gated 3rd "payday" win-back nudge, off by default (WINBACK_ENABLED, NUDGE_WINBACK_DAYS), logs to email_events (PR #13, stacked on #11).
- src/email-provider.js - console/mock/Mailchimp-stub adapter, no creds needed yet (PR #14).
- src/attribution.js + scripts/attribution-report.js - nudge to conversion last-touch report (PR #18).

SEO / marketing:

- robots.txt + src/robots.js generator (PR #16).
- src/related-products.js - relatedness ranking for internal linking / cross-sell (PR #22).
- src/product-feed.js - Google Merchant / Meta catalog items + RSS XML (PR #23).

Ops / quality / performance:

- src/catalog-qa.js + scripts/catalog-qa.js - pre-publish product validation (PR #15).
- src/order-health.js + scripts/order-health.js - stuck / at-risk order alerts (PR #20).
- src/perf-budget.js + scripts/perf-budget.js - client asset byte budgets, report-only (PR #19).

Experimentation / logistics:

- src/ab-test.js - deterministic weighted A/B assignment (PR #21).
- src/shipping.js - ships-from + delivery-window estimates by region (PR #24).

### Integration wiring backlog (unlocks once the above merge to main)

Most further value is wiring, not new modules - it needs the blocks above on
main first, otherwise CLIs/tests cannot import them:

- Route real nudge sends through email-provider (currently console-only).
- Render related products + ships-from label + delivery estimate on product/shop pages.
- Add a scheduled job/workflow to regenerate the product feed (mirror the sitemap workflow).
- Wire order-health and attribution into an ops dashboard / daily digest.
- Re-enable the widened coverage gate once the tested modules are on main.
- Revisit the server.js data-stitch path so a stitch DB error cannot 500 a paid checkout.

### Known external blockers (do not stop work - see autonomous-execution directive)

- Empty SONAR_TOKEN Actions secret is the only red X on every PR (SonarCloud step).
- No Mailchimp account/keys, no live Stripe keys, no live DB migration verification this session.

## Next milestones (in order)

Note: this layout is a working path, not a strict sequence. We will adapt as we learn what customers respond to, what SEO rewards, and what ops load looks like.

Next build block (queued):

- Content hub v2: build 2–3 more topical guides and interlink them from the shop and product pages. Then resume with local landing pages and ops dashboards.

Recently completed:

- Speed-to-profit: email capture + abandoned cart recovery with 1-day and 7-day nudges (email provider to be wired later).
- Checkout friction: payment methods are now configurable from env, and the trust strip accurately reflects Stripe + PayPal only when PayPal is enabled.
- Ads tracking + attribution: UTM capture, persistence, order/Stripe metadata, and admin visibility were already in place; plan updated to reflect this.
- SEO resilience v1: per-tenant sitemap.xml and robots.txt, product JSON-LD with reviews, UGC review videos, and one "Senior Dog Mobility" content hub page.

Future execution (not next; revisit after sitemap / schema):

- See AGENTS.md for the full SEO + nudge + automation backlog.
- Priority candidates: reviews on product cards (already partially in place), local landing pages, ops dashboard + alerts.

Speed-to-profit module (build blocks, in recommended order):

- Offer + trust strip across key pages (shop, product, cart): delivery window, returns promise, support response time, secure checkout
- Cart AOV lift: free-shipping threshold progress + 2–4 relevant add-ons (rule-based, pet-layer safe)
- Curated bundles / starter kits (problem-based: travel safety, home safety, anxiety, hygiene)
- Reduce checkout friction (when available in Stripe Checkout): enable Apple Pay + Google Pay + PayPal
  - Guardrail: only mention payment methods in the trust strip if they are actually enabled and visible at checkout
  - Risk note (future): dynamic pricing (frequent price changes, per-user pricing, inconsistent totals) can trigger fraud/risk flags at the payment gateway
    - Mitigation: price is always server-authoritative and signed; keep line items + shipping + taxes deterministic; avoid changing totals between cart and checkout; log/audit price rules; roll out gradually per tenant
- Ads tracking + attribution (minimal, privacy-safe):
  - Capture UTM params on landing (utm_source, utm_campaign, utm_content, utm_term) and persist per tenant
  - Attach attribution to orders + Stripe metadata (source of truth for paid ROI)
  - Track funnel events: add_to_cart, begin_checkout, purchase (server-side where possible)
  - Admin visibility: show utm_source/utm_campaign on orders list to spot what’s actually working
- SEO follow-on for bundles/kits (so bundles become real growth pages):
  - Create 1–3 kit landing pages (one page per kit) with problem-first copy and internal links to included products
  - Add dynamic kit FAQs (product-safe, pet-safe) + FAQ schema on kit pages for long-tail capture
  - Add ItemList schema on kit pages and strong internal linking (shop -> kits -> products)
- SEO machine v1 (2–3 solid pages/week, minimal ongoing effort):
  - Standard page templates:
    - Kit landing page template (problem -> solution -> included products -> FAQs)
    - Problem page template (single concern page that links to 3–6 relevant products)
    - Comparison page template (only where factual; avoid claims)
  - Publishing cadence:
    - Target 2–3 pages/week for Site #1 until first 30–60 pages are live
    - Start with kits + problem pages in the first niche silo
  - Measurement loop (low overhead):
    - Weekly check: Google Search Console impressions/clicks + top pages gaining traction
    - Track: pages published/week, pages indexed, top 10 queries per silo
- Build-your-own bundle tiers (e.g. 3 items = 10% off, 4 = 15%, 5 = 20% — only if margins allow)
- Proof stack on product pages (guarantee/warranty badges + “why trust this” claims; add real reviews/UGC later)
- Lead magnet + email capture (pet safety checklist / travel safety guide) + welcome email
- First-order incentive OR free-shipping threshold (choose one primary offer to avoid confusion)
- Problem-based collection navigation (shop by problem, not just product type)
- Abandoned cart email automation (delay + dedupe + 1–2 touches; provider: Mailchimp once onboarded)

Speed-to-profit module (extra tactics from UK/US leaders):

- Guided bundles (problem/concern-first): choose a goal first, then recommend a kit (avoid “pick anything” overwhelm)
- Gift-with-purchase thresholds (simple freebies at spend thresholds; often better than % discounts)
- Shipping protection toggle (optional add-on; choose provider later; keep wording careful)
- Proof upgrades: quantified claims (where justified), “as seen in”/awards (only when real), and clearer warranty/guarantee terms
- Membership-lite perks (later): free shipping + small extra discount; avoid heavy account complexity early
- Pet Passport (later, safe V1): no-login profile stored in browser + used for recommendations/segments
- BYO box / subscription-style bundles (later): discovery + repeats model; only after core store is stable

14-site viability foundations (bake in early, in logical order):

- Tenant/site separation (brand name, support email, currency, catalog allowlists) so each site can differ without forking code
- Canonical + redirect discipline so cloned sites don’t create duplicate-index chaos
- Shared ops events/flags so one dashboard can run the whole portfolio (orders + order_events + needs-attention)
- Offer system as configuration (free-shipping threshold, trust strip copy, first-order offer) so future sites can vary safely
- Product data guardrails stay strict (pet layer, safety/materials, warehouse/shipping) to prevent a low-trust “dropship farm” outcome

Later (only once traffic + ops are stable):

- Community/chat and engagement points
- Advanced personalisation (“others bought”), heavy AI recommenders
- Full single-customer-view CDP-style data stitching — NOW ACTIVE, see "Standing goal: fully data-stitch the site" near the top
- Tiered rewards / loyalty programme (Bronze → Silver → Gold → Platinum → Black) — see "Standing goal (later): tiered rewards / loyalty programme" near the top

Note: implement these as small, safe blocks. The exact order can adapt, but the general principle is: trust first, then AOV lift, then automation.

## Profit milestones (updated with shipping progress + add-ons + starter kits)

These features typically increase AOV and reduce checkout drop-off. They do not create traffic by themselves, but they improve the value of each visitor and make paid experiments/SEO traffic more profitable.

- $1k/month profit (Site #1): target month 4–6 after launch if publishing cadence (2–3 pages/week) is sustained and fulfilment/support is stable
- $2k/month profit (Site #1): target month 7–9 after launch once kit pages + problem pages begin ranking consistently (SEO machine v1)

Wallet payments impact note (Apple Pay + Google Pay + PayPal): if enabled and used by the audience, expect roughly ~0–1 month faster to $1k and ~1–2 months faster to $2k due to reduced mobile checkout friction.

1. Membership tiers (Stripe subscriptions)

- Decide tier count, names, pricing, and perks.
- Add a membership page and Stripe subscription checkout flow.
- Add a webhook endpoint (later) to confirm subscription status reliably.

2. Multi-site engine (14 sites from one codebase)

- Per-domain configuration: theme, copy, niche selection, SEO meta.
- Clear separation between "site config" vs "engine".

3. SEO + marketing foundation

- Unique landing pages per site/niche.
- Structured data (JSON-LD) strategy.
- Sitemap strategy for multi-site.

4. Dropshipper product ingestion (curated launch)

- Start with curated product lists (20–50 per niche).
- Upgrade to automated feeds after v1.

## Pet site: launch-before-stock + front-loaded ads (decision, 2026-09-27)

- Put the pet site live on its domain BEFORE products exist (target: Oct 2026, products ~Dec 2026). Real guide/category/about pages, products marked "shop opening soon" with a notify-me email capture. Not a bare coming-soon page (thin, indexes badly). Search Console + sitemap on day one so domain age/crawl history accrue.
- **Ads rule: front-load, do not drip.** No meaningful spend until products AND ~10 reviews exist. Then one big month (~£500–800, Google Shopping + Meta retargeting on 3–5 best-margin SKUs) to buy first orders, reviews and algorithm data. Months 2–3: retargeting only, ~£100–150/mo. Then £0 unless one SKU shows >3x profit return, in which case scale that SKU only. Ads do not lift SEO directly; the reviews/sales they buy do.
- Realistic arc (chart: `/home/ubuntu/pet-plan/pet_path_to_2k.png`, regenerate if needed): ~$2k/month net around month 15 (Jan 2028) at ~150 orders/7,000 visits a month, 35% margin. Downside case plateaus $600–900. Biggest single lever is margin: 50–55% (wholesale, hold some stock) pulls $2k forward ~5 months on the same traffic.

## OTHER PROJECTS (separate from the pet engine and Roxjaya — do not lose these)

### Other project A — Local services lead generation (Norwich) — DO SOON (Oct 2026)

- Purpose: fastest realistic side income; ads-arbitrage, not SEO-dependent.
- Model: one niche per site, Norwich-specific, real content; Google Search / Local Service Ads (£5–15 CPC); sell exclusive leads to 2–3 local trades at £20–60/lead or a monthly retainer.
- Niche criteria: high job value, urgency (search-and-call, no shopping around), trades already visibly advertising. Candidates: drainage/emergency plumbing, locksmiths, tree surgery, skip hire.
- Sequence: 1 niche in Oct (bottleneck is finding trades who will pay, not the site), first cash Nov (~£200–400), add 2nd niche once 1st pays. Realistic end-Jan 2027: 2 niches, £600–1,200/mo with £150–300/mo ad spend. £2k+/mo is more like Mar–May 2027 with 3–4 niches. Do NOT launch 4 at once.
- Build: reuse engine (tenant, forms/submissions, SEO scaffolding) — about a day per site; keep as separate tenants, no pet/Roxjaya coupling.
- Rejected on review: directories/B2B matchmaking portals (chicken-and-egg, incumbents), equity release/later-life lending leads (FCA promotions, high CPC), cyber/security/waste B2B leads (national brokers; unpaid selling for months).
- Next step when picked up: shortlist 3 niches with Norwich search volume + CPC and a trade list to pitch.

### Other project B — B2B SaaS — FUTURE

- Better business long-term (recurring, ~90% margin, sellable) but 6–12 months to first paying customer; "B2B SaaS" is a category, not a niche.
- Rule: do not start from an abstract SaaS goal. Let the idea fall out of the lead-gen conversations with Norwich businesses ("I'd pay for something that just does X"), then build on the engine.

### Other project C — Get Chris a job (workspace: `/home/ubuntu/job-hunt/`)

- Shortlist of 30 approved; packs generated in batches of 10 (PDF + DOCX + HOW_TO_APPLY). Not committed to this repo.

## Quick troubleshooting

- If checkout fails:
  - Confirm .env.local exists and contains STRIPE*SECRET_KEY=sk_test*...
  - Restart npm start
  - Retry: shop.html -> add to cart -> cart.html -> checkout

## Multi-tenant commerce — build status (Nov 2026 session)

Shipped this session (all on `main`):

- **Order-confirmation emails** — `sendOrderConfirmation` fires from both `ORDER_PAID` webhook paths, tenant-branded From line (brand name + platform mailbox), deduped via `email_events` type `order_confirmation` so Stripe retries can't double-send. Best-effort: mail failure never fails the webhook.
- **`GET /admin/tax-report`** — paid-order aggregation by tenant+currency: subtotal, discounts, tax, totals (minor units), order counts. `?tenant=all` platform view, `?group=month`, `?format=csv`, `?from/?to`. Same `requireAdmin` auth.
- **Platform billing v1** — migration `012_platform_billing.sql` + `GET/POST /admin/platform-payments`. Records what tenants pay us (setup/subscription/addon; bank transfer/cash/stripe method field). `?aggregate=1` rollup for MRR-style reads.
- **Refunds** — `charge.refunded` webhook: full refunds mark order `refunded` (drops out of the paid-only tax report); partial refunds keep `paid` + log a flagged order event. Branded refund notice emails, same dedup pattern.
- **Working rules added to AGENTS.md** — verify-don't-recall + use-the-reference, with the hero-effect saga as the worked example.

Still open (next blocks):

- Stripe checkout for platform billing (tenant-facing payment link for setup fee + £60/mo) — needs product/price config, build gated on env.
- Payment-failed customer email (order `failed` → retry link) — partially covered by cart nudges today.
- Fulfilment/shipping emails — needs a fulfilment flow first.
- `STRIPE_AUTOMATIC_TAX=1` is still off until merchant accounts enable it; `amount_tax` stays 0 until then.

Local server note: `npm start` runs on **:3000** with no env (ADMIN_API_KEY/DATABASE_URL unset → admin endpoints return 500 locally, by design). A previous :3100 instance carried the env — killed during restart; restart with env vars set if needed.

## Review fixes (Opus review pass, Oct 2026)

Commits `db76c7d`, `f467d2d`. Findings + fixes:

- **Static leak closed** — the static handler served the whole repo (server code, PROSPECTS/BILLIONS docs, migrations, alerts ledger with customer emails). Now guarded by `src/static-guard.js` (allow-list for public root `/data/` files; 31 tests). If anything public ever 404s, add it to `PUBLIC_ROOT_DATA_FILES` there.
- **Account-link poisoning closed** — links built from tenant hostname / `PUBLIC_BASE_URL`, never `Origin`; known customers only; rate-limited.
- **Path-mounted tenants work** — `resolveTenantForPublicWrite` lets `domain.com/<tenant>/` pages capture leads, submissions, pageviews and run checkout under the right tenant (claim must match the page path; a real tenant hostname always wins).
- **Webhooks** — `stripe_events.processed_at`: retries after failures re-run properly; processing errors → 500. Delayed payments stay pending until `async_payment_succeeded`. Refunded orders can't be flipped back to paid.
- **Fulfilment** is `orders.fulfilled_at` (status stays `paid`) so revenue/tax/account views keep counting it.
- **Renewals** — retry-safe order id, tax + payment intent recorded, unknown tenant → `unattributed` (escalated), never `default`.

**Deploy checklist:** run `node scripts/migrate.js` (applies 013 + 014; the server also self-applies 011–014 on first commerce use). Set `PUBLIC_BASE_URL` in production so emailed links point at the real domain for tenants without a hostname yet.

**Known, deliberately left:** `/api/shipping-estimate` + `/api/free-shipping-progress` have no frontend caller yet (tested modules, cart-nudge features waiting to be wired); checkout success URL still derives from `Origin` (only affects the requester's own session); `server.js` split into modules (webhooks / email / ops / admin / seo / commerce) is a future refactor, not started.

## Station 9 HQ + local Postgres (Oct 2026)

**HQ** — internal control panel at `/hq` (admin key, saved per device; `noindex`). Pipeline by stage, contacts with tap-to-WhatsApp/IG/email, timeline (notes/DMs/calls, auto-logged stage changes and payments), money (record setup/monthly payments → `platform_payments`), and each linked client site's leads, page views and escalated site issues. Summary tiles: live clients, MRR, cash this month/all-time, follow-ups due, site issues. Code: `server/hq.js` (first module split out of `server.js`), page `hq.html`, schema `migrations/015_hq.sql`, tests `tests/hq.test.js`.

**Local database** — Postgres 17 via Homebrew, runs as a background service (`brew services start|stop postgresql@17`). Database `roxjaya`; `.env.local` (gitignored, owner-only) holds `DATABASE_URL`, `ADMIN_API_KEY`, `PUBLIC_BASE_URL`. Apply schema: `node scripts/migrate.js` (idempotent). Shell: `/opt/homebrew/opt/postgresql@17/bin/psql -d roxjaya`.

**Production** still needs its own Postgres (Railway: add the Postgres plugin to the project, which sets `DATABASE_URL`), plus `ADMIN_API_KEY` and `PUBLIC_BASE_URL` env vars, then run migrations. That step needs the Railway account owner.

`data/alerts.json` and `data/exceptions.json` are now runtime ledgers (gitignored, may contain customer emails); the server recreates them if missing.

## Gym desks: Money & tax page + per-gym keys (Oct 2026)

- **Per-gym desk keys** (`server/desk-auth.js`, table `desk_keys`): each gym's key opens only its own Coach desk + Money page, whatever the request claims. Issued/replaced from HQ (gym → "Their desk" → Make desk key; shown once, copy or send on WhatsApp). The platform `ADMIN_API_KEY` still opens any desk. The old desks used the master key and resolved the site by hostname — both fixed (desks now also work on shared-domain `/<site>/` links).
- **Money page** at `/<site>/money/` on all 11 sites (shared template `server/desk-money.html`, branded with each site's stylesheet + desk masthead; "Money" button added to every desk's tab bar, source included so regeneration keeps it). Money in/out, monthly table, bank-transfer reservations to confirm (Paid → books; Not paid), remove entries (voided, never deleted), accountant CSV (formula-injection safe). Paid website orders included automatically.
- **Tax guides** (`src/tax-rules.js`, rules checked 13 Oct 2026 against official sources, cited in code + on the page):
  - Indonesia (Dina): PPh Final UMKM 0.5% of gross takings, first Rp500 juta/yr tax-free for individuals, Rp4.8 miliar ceiling, pay by the 15th of next month (PP 55/2022 + PP 20/2026, PMK 81/2024). Per-month estimate + due dates.
  - UK gyms: rolling-12-month takings vs £90k VAT threshold (watch/near/over), tax-year income/costs/profit, MTD thresholds (£50k/£30k/£20k) + next quarterly deadline.
  - Per-site override in `tenants.json`: `"accounting": { "country", "currency", "taxpayer": "individual|pt_perorangan", "vatRegistered": true }`.
- Schema: `migrations/016_accounts.sql`. Plain DATE columns now come back as `YYYY-MM-DD` strings (db.js) — fixes a BST off-by-one-day bug.
- Tests: `tests/tax-rules.test.js` (incl. DJP's own worked example), `tests/accounts.test.js`.

## Money page: import from bank / booking app (Oct 2026)

Every site's Money page (`/<site>/money/`, shared template — all 11 sites incl. Dina's) has **"Import from your bank or booking app"**: pick a CSV, review, tap Add. Covers payments that never touch the website (direct debits, transfers, cash paid in).

- Engine `src/csv-import.js` (36 tests): UK exports (signed Amount, or Money in/Money out / Credit/Debit columns, DD/MM/YYYY) and KlikBCA/myBCA (account/period preamble, `'DD/MM` dates with the year from the Period line incl. Dec→Jan, CR/DB flow column or "… CR" suffix, `PEND` rows skipped until cleared, totals ignored); booking/payments-app exports via generic column guessing; Indonesian/UK number formats; auto-categories by keyword.
- Server re-parses the file on commit (client numbers never trusted). Duplicates blocked by a fingerprint (`ledger_entries.import_hash`, migration 017) so overlapping statements never double-count; hand-entered payments with the same date+amount are flagged; **Stripe payouts are flagged and unticked** because website sales are already counted from orders.
- **Bank-transfer reservations auto-match** (reference in the bank description, or same amount within 14 days): importing Dina's BCA statement confirms the reservation and books it in one go.
- Wrong columns? "Columns look wrong? Fix them" lets the owner remap + switch day/month order, then re-check.

## Record keeping rules (UK + Indonesia) + backups (Oct 2026)

- Rules in `src/tax-rules.js` (`RETENTION_RULES`, sources cited): **UK** self-employed keep records ≥5 years after the 31 January filing deadline (2026/27 → until 31 Jan 2033, matches gov.uk's example); **Indonesia** 10 years, kept _in Indonesia_ at the taxpayer's home/business (UU 28/2007 KUP art. 28(11)) — so the owner's downloaded file is the legal copy.
- Money page **"Keeping your records"** card: the site's country rule + keep-until date, a reminder until the owner downloads their own copy of the last finished period (ID: last calendar year; UK: last tax year), "Download {period}" and "Download all years". Year picker lists every year since the first record (was a fixed 3). Downloads are logged (`ledger_exports`, migration 018); our admin downloads don't clear the owner's reminder.
- Nothing financial is ever pruned (retention sweep only touches page views, Stripe event logs, email logs). Removed entries are voided, not deleted.
- HQ → gym → "Download all their records" for offboarding: send it to a leaving gym.
- **Backups:** `npm run backup` → `backups/roxjaya-YYYY-MM-DD.sql.gz` (pg_dump, gzip, keeps 35 days; folder gitignored, owner-only perms, blocked from the website). Restore tested into a scratch DB. Production: enable the host's database backups too and copy these files off-server.

## Server architecture (after the Oct 2026 refactor)

`server.js` went from 6,880 lines to ~210 lines of **wiring only**: read settings → shared live state → middleware and routers mounted in the exact order requests must meet them (order matters; see the warning at the top of the file). All logic lives in `server/` (engines + route modules) and `src/` (pure, unit-tested helpers).

| Module                                                                                                       | What it owns                                                                                         |
| ------------------------------------------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------- |
| `server/data-files.js`                                                                                       | products/reviews/tenants JSON (cached per on-disk version), safe read/write                          |
| `server/tenancy.js`                                                                                          | admin auth (constant-time), tenant resolution (hostname / shared-domain page path), trusted base URL |
| `server/middleware.js`                                                                                       | canonical host redirect, 5xx tracking, cache policy, guarded static files                            |
| `server/email.js`                                                                                            | all outgoing email (Resend/sendmail), branded order emails, alert email builder                      |
| `server/commerce.js`                                                                                         | schema bootstrap, stock reserve/capture/release, account tokens + page, data stitch                  |
| `server/ops.js`                                                                                              | alerts, exceptions sweep, retention, heartbeat (live state linked via `attachOpsState`)              |
| `server/stripe-webhook.js`                                                                                   | the Stripe webhook                                                                                   |
| `server/checkout.js` · `shop.js` · `catalog.js` · `product-pages.js` · `seo.js`                              | storefront                                                                                           |
| `server/sites.js` · `guides.js` · `desk-money.js` · `desk-auth.js` · `accounts.js` · `leads.js` · `inbox.js` | coaching sites, desks, Money page, leads, owner inbox + digest                                       |
| `server/hq.js` · `admin-ops.js` · `admin-billing.js` · `admin-orders.js` · `health.js` · `receptionist.js`   | HQ + platform admin, health, phone receptionist                                                      |

Rule for modules: **never read `process.env` at load time** (server.js loads `.env.local` after imports run) — read at call time, or receive the value from server.js when mounted.

**Refactor safety net (`tools/`)** — run `tools/verify-refactor.sh` after any server change: route-order snapshot (149 routes), 300-probe HTTP behaviour snapshot, 19 signed Stripe events replayed with the DB outcome diffed, full tests + lint, and (if the pre-refactor code is running on :3200) 41 POST/admin requests compared old-vs-new. Baselines live in `/tmp/*.before.txt` (regenerate deliberately when behaviour is _meant_ to change). Helpers: `move-functions.js` / `extract-routes.js` (parser-based moves), `prune-imports.js`.

**Found during the refactor, not changed (behaviour kept identical; candidates for a follow-up):**

- `payment_intent.payment_failed` can't match checkout orders (the payment intent id is only stored on completion) — failed card attempts rely on session expiry instead.
- A second _distinct_ `checkout.session.completed` event for an already-paid order would re-run the customer-totals stitch (Stripe normally sends one per session; low risk). Making the stitch idempotent per order would close it.
- `server/routes.js` and `server/sponsor-visuals.js` are empty placeholder files from before — safe to delete when convenient.
- Fixed: Twilio receptionist now fails closed in production when `TWILIO_AUTH_TOKEN` is missing (set `NODE_ENV=production` on Railway).

## HANDOVER — 15 Oct 2026 (START HERE — supersedes the 14 Oct handover below it)

Read this section only. Everything a new session needs is here; do not go searching the rest of the plan.

### 0. Where things live (so nobody hunts for the repo again)

- **GitHub:** `chriswwworldwide/desir-noir.css` (GitHub also calls it `Arciteq-Digital.css` — same repo, pushes redirect). Branch of record: `main`.
- **Chris's Mac clone:** `~/Desktop/roxjaya` (folder is called _roxjaya_ even though it is the whole engine). To open it in Terminal: Spotlight → "Terminal" → type `cd ~/Desktop/roxjaya` → Enter. If Chris says work was done "in another window", ask him to run `git push origin main` there before concluding it is lost.
- **Devin's clone (this box):** `/home/ubuntu/repos/dn-main`. Older clone `/home/ubuntu/repos/desir-noir-css` also exists — ignore it.
- **Ross's raw material (HTC):** now IN the repo at `scripts/reskin/htcfisher-assets/source/` — 38 photos (`htc-01..38.jpg`), `contact.jpg` contact sheet, `ROSS_VOICE.md` (his IG voice sheet), `captions/cap-01..24.png` (IG caption screenshots, event-matched to the photos: Málaga, Glasgow, Manchester, Istanbul, Cardiff, gym, beach BBQ).
- **Run locally:** `npm ci` once, then `PORT=3000 npm start` → `http://localhost:3000/<slug>/` (e.g. `/htcfisher/`, `/racetoframe/`). Preview URL for Chris = the Devin preview chip / `https://3000--<session-id>.preview.devinapps.com/htcfisher/` (he must be signed in to app.devin.ai). He just wants the URL, nothing else.
- **Chris:** non-coder. Plain British English, numbered click-by-click steps, exact button names. Never deploy to Railway without him saying so. Standing rule: once a change is agreed, merge to main without asking.

### 1. The big picture — how the three things fit

1. **The engine (Global).** One Node/Express multi-tenant codebase. `server.js` + `server/` modules, Postgres, Stripe, `data/tenants.json` = the list of every site and which hostnames map to which folder. Shared templates/CSS/JS live in `roxjaya/` — **Roxjaya is the master copy that every gym site is generated from.**
2. **Roxjaya (Dina's site, roxjaya.com, live on Railway).** Dina Rosdiana's HYROX coaching brand in Jakarta. Bahasa-first, personal, women-friendly. It is where every feature is built first: Split Analyser, race predictor (`roxjaya/predictor.js` + `predictor.html`), guides autopilot, coach desk, Money page, HQ at `/hq`. Brand pass (make the front door _her_, not corporate) is planned but not started — see task 87 / memory.
3. **The gym demo sites (Local reskins of Roxjaya).** `node scripts/reskin-tenant.js scripts/reskin/<slug>.demo.json` copies `roxjaya/` → `<slug>/`, swaps brand/colours/copy/photos (per-tenant assets in `scripts/reskin/<slug>-assets/`, layered over `hustle-assets` placeholders), registers the tenant. Built so far (11 incl. Roxjaya): `racetoframe` (Hannah Burgon, **the perfected model — copy her, not Dina**), `hustle`, `burgonfitness`, `pacegym`, `hyroxdoncaster`, `gym64`, `nutrifit`, `kore`, `fennellfitness`, `htcfisher` (HTC Christchurch / Ross Fisher — #2 prospect, the one we are polishing now). The business play (BILLIONS.md): demo-first cold pitches to UK HYROX gyms/coaches, £300–500 one-off or £40–60/mo. So: **features built in Roxjaya flow down to every gym site on the next regenerate; anything gym-specific stays in its `.demo.json` + assets folder.**

Rule of thumb: editing `roxjaya/*` or `server/*` = Global (affects all 11 sites, explain impact); editing `scripts/reskin/<slug>.demo.json` or `<slug>-assets/` = Local.

### 2. Exactly where we stopped (HTC Christchurch fixes, branch `devin/1791989144-htc-fixes`, pushed)

Chris reviewed the HTC demo and asked for three fixes, then a new preview URL. Status:

**Done (in the branch, regenerated, NOT yet eyeballed in a browser):**

- Station photos de-duplicated in `htcfisher/stations-prep.html`: new files `sled-push.jpg` (htc-19), `burpee.jpg` (htc-34), `rowing.jpg` (htc-30), `wallballs.jpg` (htc-36), `gym-crew.jpg` (htc-15); `coaching.jpg` now htc-38; `race-pair.jpg` now htc-22 (was a duplicate of the hero, htc-08). Wired via `extraPairs` in `scripts/reskin/htcfisher.demo.json` (src+alt string swaps).
- Hero effect: HTC `emerge.js` was already identical to Hannah's; the only difference was Hannah's page shows the 4-effect roll. `extraPairs` now changes `const demo = fx === "demo";` → `|| fx === null` so HTC auto-plays the four effects on load like Hannah's. **Verify this visually against `/racetoframe/` and copy whatever still differs — Chris wants "a straight lift from Hannah's page".**
- Station 9 venue photos downloaded (Pexels, free licence): `venue-restaurant.jpg` (pexels 32795634, candlelit table) and `venue-nightclub.jpg` (pexels 5191133, dance floor) in `scripts/reskin/htcfisher-assets/images/`.

**UPDATE (later on 15 Oct, Mac session) — steps 1–5 DONE, branch `devin/htc-station-photos`:**

- Real cause of the failed swaps: the shared pack (`shared-packs/uk.json`) writes those alt texts with **copyOverrides**, which run _after_ all `extraPairs`. Fix = the HTC swaps now live in HTC's own `copyOverrides` (tenant overrides run after the shared ones). Rule: to change anything the UK pack's copyOverrides produce, use a tenant copyOverride, not an extraPair.
- Stations page: every station has its own photo of the right move where Ross's pack has one (SkiErg = htc-20, farmers = htc-01, wall balls = htc-10 overhead, burpee = htc-08 cropped leap, page top = gym-crew). The pack has no real burpee or wall-ball shot, so those are best-fit Ross photos (Chris chose that over stock). HTC frames station photos from the top (`object-position`) so heads aren't cut off.
- Station 9: main photo = real local venue, The Noisy Lobster, Avon Beach, Mudeford (Geograph, Steve Daniels, CC BY-SA 2.0, credited under the photo). Station 10 stays a stock dance floor (Chris chose "local + stock mixed"). Halo, Bournemouth (Geograph, CC BY-SA) is the local nightclub option if wanted.
- Hero: the `fx === null` auto-play pair was REMOVED. It made HTC run the WebGL demo instead of Hannah's default wipe + confetti, and the hero stayed blank in testing. HTC `emerge.js`/`hero-reveal.js` are now identical to Hannah's apart from colours.

**Original notes (kept for history):**

1. **Station 9 swap is failing.** `extraPairs` run against the _source_ `roxjaya/` files **before** `roxjaya`→`htcfisher` path renaming, so pairs must match the Roxjaya source strings (`src="/roxjaya/images/...` + Dina's alt text), not the HTC output. The two Station-9 pairs and two station pairs (`rowing`, `wallballs` → still show `carry.jpg`/`wallball.jpg`) were written against HTC output and matched nothing. Fix: open `roxjaya/station-9.html` (~line 165 and ~218) and `roxjaya/stations-prep.html` (lines 352, 444) and copy the exact source strings into the pairs. Then check `grep -c venue- htcfisher/station-9.html` > 0. (The pairs that DID work matched because the racetoframe parent config had already renamed those slots.)
2. Chris would prefer venues "he'll know" — Christchurch/Bournemouth. Can't get royalty-free shots of specific venues; keep generic good-looking ones and say so.
3. Regenerate: `node scripts/reskin-tenant.js scripts/reskin/htcfisher.demo.json`, then **restore `data/tenants.json` formatting** (script rewrites the whole file): `git show HEAD:data/tenants.json > data/tenants.json` is fine when no tenant change is needed.
4. Eyeball: `/htcfisher/` desktop + 390px mobile (hero shows Ross, 4 effects roll, menu fits), `/htcfisher/stations-prep.html` (no repeated photos, right station), `/htcfisher/station-9.html` (restaurant + club photos). Playwright works over CDP: `chromium.connectOverCDP("http://localhost:29229")` with `playwright-core`.
5. `npm run lint`, `npm run type-check`, `npx vitest run`; PR; merge; give Chris the preview URL. Known: CI "Lint + Format" is red on main already (prettier SyntaxError in every tenant's `hyrox-<city>.html` — shared template bug, not ours; fix separately if asked). SonarCloud always red (no token).

### Doncaster build — 15 Oct 2026

- HYROX Doncaster source pack now lives at `scripts/reskin/hyroxdoncaster-source/`: 52 public-page photos, 15 caption screenshots and `SOURCE_NOTES.md` with voice/fact/photo-ownership rules. Photos 123 (head-on sled), 124 (sunlit rower) and 126 (window silhouettes) are generic, not Doncaster; only use them as labelled exercise/atmosphere imagery. The finished station page currently uses Doncaster photos for seven movements and a free Pexels sandbag image for lunges.
- `scripts/reskin/hyroxdoncaster-assets/` is the persistent generated-image overlay. Hero = real Doncaster group; story = coach/athlete; gallery = Doncaster material only. Station mapping has been browser-checked to prevent exercise mismatches.
- Public facts used: Unit 9 Guildhall Industrial Estate, Kirk Sandall DN3 1QR; phone 07742 353825; Instagram `@hyrox_doncaster`; six-week introduction; 17 coached sessions/week; full simulations for members/non-members. Prices are deliberately omitted until Nigel confirms them. Results and Station 9 are explicitly labelled as preview features, not existing services.
- Doncaster uses the standard two-row sales navigation but an opt-in single-intro Train menu; its fake local HYROX race guide and invented coaching tiers are removed from public navigation. Remaining task: final checks, tests, PR/merge and Station 9 preview URL.

### 3. Then (agreed, not started)

- **NEXT REMINDER — unlock and wire the race predictor for Dina.** `predictor.js`/`predictor.html` already exist in Roxjaya but Dina's tenant setting is off and nothing links to it. Switch it on, add it to her nav/home, and check the Bahasa copy. The predictor is now prominent in the generated gym-demo navigation; Hannah's site is `burgonfitness` (not `racetoframe`, which is Gregor & Hattie). Then add the feature to the pitch copy in `BILLIONS.md` and `PROSPECTS.md`.
- Homepage tier cards on HTC still say Warrior/Hybrid/Elite with made-up prices; real prices (£15 drop-in, £35.99 pack, £100 doubles, £150/mo online) are on the pay page. Fix once Ross says what he sells.

### 4. Credits note

Chris burned ~$60 in about an hour on 15 Oct. The cause is almost certainly this very long session (weeks of history, ~60 pasted images) — every reply re-reads all of it. **Start fresh sessions for new blocks of work; do not resume the old one.**

## HANDOVER — 14 Oct 2026 (older — superseded above)

**State:** everything committed on `main`, lint/types/tests green (382 tests). Local Postgres running (`brew services start postgresql@17`), db `roxjaya`, `.env.local` holds DATABASE_URL / ADMIN_API_KEY / PUBLIC_BASE_URL. Server: `npm start` → :3000. HQ: `/hq` (admin key in `.env.local`).

**Built recently:** HQ control panel; per-gym desk keys; Money page on all 11 sites (ledger, bank/booking CSV import incl. BCA, reservation auto-confirm, UK VAT/MTD + Indonesia PPh Final guides, record-keeping rules + all-years download); `npm run backup`; server.js refactor (6,880 → ~210 lines, 26 modules in `server/`, ~51% faster responses). Safety net for any server change: `tools/verify-refactor.sh` (baselines in /tmp — regenerate if /tmp was cleared: see "Server architecture" section above).

**Waiting on Chris:**

1. **Railway:** add Postgres (+ backups on), set `ADMIN_API_KEY`, `PUBLIC_BASE_URL`, `NODE_ENV=production`; then run `node scripts/migrate.js` and smoke-test HQ + desks live.
2. **Full-size IG screenshots** per gym, AirDropped to a Mac folder (pasting into chat shrinks them to 295px — too small). HTC Christchurch first.
3. Real handles for KORE, HYROX Doncaster, Fennell Fitness.

**Prospect handles:** Hannah @hannahburgon_pt · Hustle @hustle_norwich/@hustle_wymondham · Dina @dinabawden87 · HTC @hyroxchristchurch + @coachrossfish (confirmed) · Race to Frame @gregorandhattie · Pace @pace_gym_uk (verify) · Gym64 @gym_64 · NutriFit @nutrifitgym.uk · KORE / Doncaster / Fennell not found.

**HTC Christchurch (Ross "Fish" Fisher) — now #2 prospect after Hannah. Research done, demo not yet updated (`scripts/reskin/htcfisher.demo.json`):**

- Site: hyroxtrainingclubchristchurch.co.uk (Wix, 1.09 MB / 74 scripts, no structured data; ours ~44 KB / 7 scripts). Good copy + his own lap-pace calculator — pitch as bolt-on "crew home", never knock his site; he posts about authenticity, so no hype.
- Facts: ex-national swimmer, Ironman, proud dad; solo 1:24:34 → 1:10:32; doubles 0:59:19 Dublin (with Steve); L1 HYROX coach, 60+ athletes. Based ROXBOX/GTC Health Club inside Advantage Padel, Unit 20 Christchurch Business Park, Radar Way, Mudeford BH23 4FL. Prices: online £150/mo, doubles £100 each, drop-in £15; membership via GTC. Timetable: Mon Rebel, Tue/Wed Lift + Run Club, Thu Engine (doubles), Sun Hyrox Community Sesh 8–9am; new "HYROX Lite" class.
- Community (from IG): Málaga 2026 crew trip ("PBs, sun, sangria… we'll be back next year! Who's joining us?"), Manchester/Glasgow crews, good-luck posts naming members (@gangeellie, @michellewesthorpe81), weekend round-ups, "Sunday Service", group runs. Voice: short, punchy, emojis 🤣🫶💥☝️, "HTCC crew", self-deprecating honesty.
- Member stories on his site: Rachel, Nick & Sam (-7 min), Dee (first Hyrox in Málaga), Michelle & Ellie (podium), Katie (CrossFit → half marathon).

**Known follow-ups (low risk):** payment_intent.payment_failed can't match orders; data-stitch not idempotent per order; empty `server/routes.js` + `server/sponsor-visuals.js` (delete with OK).

**Model tip:** Adaptive for normal work, SWE-2 (free) for simple edits, Opus only for big/risky refactors.
