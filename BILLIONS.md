# Billions

The venture file. Named for the destination; built for the journey.
Everything here is observation from the Oct 2026 strategy sessions —
what the machine is, what the maths says, and what the real competition
is doing.

## Companion strategy files

- [UK Regional Lead-Gen Plan & Chassis Handover (12 Dec 2026)](UK_LEADGEN_PLAN.md) — full decision background (PawVigil, high-ticket UK dropshipping options, live Oct–Nov 2026 UK search/SERP data), the 3-hub South East lead-gen strategy (Commercial Office Cleaning, Septic/Sewage Treatment, Conservatory Warm Roofs), combined profit curve, and technical chassis brief.
- [Gym builds and pitches](GYM_BUILDS_AND_PITCHES.md) — active lead generation, campaign-agent subscription tiers, automated advertising, data stitching, competitors and the first gym pilot. Future strategy, not an instruction to build.

## What we're actually building

Not a website company. Not a website generator. **A machine that produces
niche community platforms** — the factory (`reskin-tenant.js` + config +
assets) is the wedge; the community graph inside each tenant is the moat.

The pitch in one line: _"Your business's platform, already built — see it
before you pay."_ Demo-first, never promise-first.

## Station 9 — the platform's front door

Name: **Station 9**. ("The 9th station is the community" — the name _is_
the pitch.) Needs its own site — the product's window display — housing:

- The pitch + the three live demos as proof (Hustle, RTF, Hannah —
  _that's what the demos are for_)
- Pricing + the intake form as the CTA
- The walk-in/DM follow-through: _"here's what I'd build you → fill this in"_

Distribution hack: subtle "Site by Station 9" footer credit on every
tenant — every member of every client gym is a lead. Keep it subtle —
Bobby's demo must feel like _his_ site, not our ad.

## The intake pipeline (form → site)

Today: ~1 hour of skilled labour per reskin (research IG, screenshot
photos, hand-write config, run script). Pipeline drops that to watching
a dashboard:

1. **Intake** — form fields map 1:1 onto config JSON (brand, coach, city,
   colours, offer/prices, three voice questions)
2. **Assets** — photo _uploads_ over IG scraping: prospects know their
   best shots, better quality, zero ToS-grey. Slot by role (hero, coach
   portrait, action, group), not content
3. **Voice** — the hard bit. LLM drafts brand-voiced copy from their bio
   - three answers; eyeball once before publish
4. **Build** — form → JSON → reskin script → job queue →
   `prospectslug.yourdomain.com` (DEMO_BASE_DOMAIN mechanism already works)
5. **Preview → pay → publish** — free to look and tinker; Stripe checkout
   unlocks publish. Money enters before we ever spoke to them
6. **The platform bit** — RSVPs, results, boards live inside the site →
   £60/mo becomes switching cost, not hosting

Staging: **v1 concierge automation** (form → config draft → I check →
script → hand-sent link — kills 80% of my time, everything exists except
the form) → **v2 self-serve** (scrape/upload + LLM voice + Stripe publish
gate) → **v3 operator** (tenant dashboards, churn alerts, add-on
self-serve; I'm the frame observer, exceptions only).

## The trillion-dollar backwards maths

£1B outcome ≈ £125M ARR at ~8× ≈ **~175,000 clients at £720/yr**.
There are maybe 5–10k HYROX-affiliated gyms on Earth → HYROX alone tops
out at **£3–7M ARR**. The niche is the wedge, not the prize.

| Years   | Stage              | Shape                                                                                                        | Money        |
| ------- | ------------------ | ------------------------------------------------------------------------------------------------------------ | ------------ |
| 0–0.5   | Validation         | UK HYROX blitz — 100+ demo pitches (build is no longer the constraint), 20–50 clients, conversion-rate proof | £15–60k      |
| 0.5–1.5 | Niche domination   | UK+EU HYROX, self-serve live, remote-close motion proven                                                     | £100–400k/yr |
| 1.5–4   | Category expansion | All boutique fitness (~30–60k gyms)                                                                          | £1–10M ARR   |
| 4–7     | Platform           | What gyms _run on_ — member graph, payments                                                                  | £10–50M ARR  |
| 7–12    | Billion or bust    | Default OS for an industry segment                                                                           | £125M+ ARR   |

**Revision (post-factory proof):** the original 0–1 year assumed builds
paced the pipeline — wrong. Seven full tenant demos shipped in ~20
minutes of machine time; ~30 pitch-ready sites in 3 days is now
conservative, and Europe becomes a _weeks_ decision, not a year-two
one — the reskin machinery is already language-proven (extraPairs
carried Bahasa→English; a German/French/Spanish pack is config work,
not engineering). The binding constraint moved entirely to three
things: **conversion** (assume 10–20% of warmed demo pitches until real
data says otherwise — a great site is proof, not a signature),
**close-mode** (train-visit drop-ins are high-conviction but ~1/day;
EU scale needs the remote close — demo link + video call — to actually
work), and **retention load** (every yes is a site you now host,
monitor and keep alive — automation before volume, or churn eats the
arc). Revised honest ceiling for year one: 40–80 paying tenants if
conversion holds, which lands the niche-domination ARR a full year
early — _if_ the first ten demos convert at all. Sequence stays:
Hannah → Bobby → the seven → blitz.

The billionaire fork is ~year 3, and requires the product to mutate
twice: sites → community OS → industry infrastructure. "Very rich"
(£10–100M exit, 5–8 yrs) is achievable on this asset; billion needs the
second mutation.

## The solo-operator stack (what the machine needs)

Working backwards from "one person, giant P&L":

1. **Marginal cost ≈ zero** — template + config + AI labour (reskin script
   is exactly this). Trillion version automates _everything_; human only
   approves exceptions
2. **Sell outcomes, not tools** — nobody buys a website; they buy a gym
   that keeps members. £60/mo is retention infrastructure, not hosting
3. **Distribution through proof** — every shipped site advertises the
   next one; build the pull-in into the product (results walls, footer
   marks, community graphs)
4. **Moat = data + reputation, not code** — "AI builds sites" is already
   table stakes. Can't-clone: Hannah's podium record, Dina's voice, the
   accumulated member graph
5. **Boring rails early** — payments, onboarding, monitoring, inventory,
   tax. The part everyone skips; the part that determines whether you can
   _hold_ the revenue (why the four commerce gaps are being built
   properly now, not under client pressure)

## Why form→site hasn't worked for the big players

It exists: Wix ADI (2016), Durable, 10Web, Framer AI, Squarespace
Blueprint, Shopify's own AI onboarding. It's mostly **disappointed** —
generated brochure that does nothing, brutal churn, a graveyard of
"AI website builder" startups. The generation was never the product.

Our edges that generic builders can't copy:

- **Demo-first** — "here's YOUR site, built" beats "describe your
  business" every time; selling artifacts beats selling promises
- **Niche depth** — split analyser, race-mate boards, sim RSVPs. A HYROX
  coach sees their sport, not a tool
- **The ongoing system** — we sell what the site _runs_, not the site.
  Churn inverts when the community lives in it

Window: the "done-for-you niche platform" claim is rare for maybe
**6–12 months**, not forever — speed matters only if it fills the
pipeline; a head start without clients is just a head start.

## Shopify: steal, don't sidekick

Two lanes, both real:

- **Bolt-on** (Trojan horse): fast SEO storefront as the marketing layer,
  checkout stays Shopify. Operators already pay $40–200/mo for landing
  builders that do _worse_. Zero migration risk; every bolt-on is a
  replace candidate once trusted
- **Replacement**: simple merchants (domestic shipping, Stripe, no POS).
  Migration = a weekend. The gap list (tax, stock, discounts, accounts,
  order emails) is the floor for credibility — built ahead of first
  client, not after

Honest scoreboard — where we win: speed/CWV (structural, they can't fix
it without breaking the app ecosystem), SEO, cost shape (real Shopify
bill = plan + £100–300/mo of apps vs £60 all-in), multi-tenant by design,
automation-first. Where they still win: the long tail ("there's an app"
vs "I'll build it"), Shop Pay's saved-details edge, ecosystem momentum —
the real moat is gravity, not features.

Flagship symmetry: **Roxjaya proves community, Pawsense proves commerce.**
Shopify operators are the best possible demo-first market — they can
_count_ what a faster site is worth and already feel the same-box pain.

Don't build the rest of the gap speculatively — clients tell you which
10% matters. But make the Pawsense storefront tenant-parameterised like
the gym template so commerce reskins at gym speed.

**Steal customers, not features.** Feature-parity is a trap (8k apps, a
decade of edge cases). Nobody out-Shopify'd Shopify — the wins came from
wedges. Shopify won't notice for ≥6 months; the real enemy is our own
sales motion vs merchant trust (a broken checkout on our stack costs the
client revenue forever — hence boring-rails-first).

## Which trillion tracks we take (decided)

Verdict: stay on our path — niche platform with a data moat — but borrow
where it's free:

- **Track 1 (labour pricing): TAKE.** The receptionist bot isn't a
  "£25 chatbot add-on" — it's a front-desk hire. Reprice/repitch as
  _"your £25/mo receptionist"_ — payroll framing at our scale.
- **Track 4 (zero per-customer work): STEER INTO.** The reskin is our
  only per-customer cost; the intake form + voice engine + automation
  pipeline exist to zero it. Pushing there takes us ~3 of 4 trillion
  properties without a pivot.
- **Track 3 (outcome pricing): partial borrow.** Once we can measure
  RSVPs/leads captured, add a performance component to pricing.
- **Tracks 2 (machine customers), 5 (fully-digital markets): skip.**
  Physical gyms can't be digital — that's the moat's source.
- **Track 6 (distribution-first): already have** — demo-first IS
  distribution thinking; footer credit compounds it.

## Voice engine (planned)

Two layers — the separation is the product:

1. **Baseline** (learned): LLM pass over the client's IG captions, site
   copy, and intake answers → structured `voice.json` per tenant
   (vocabulary, rhythm, emoji habits, humour style, never-says).
   `VOICE.md` for Dina is the hand-written ancestor of this file.
2. **Dials** (declared): axes on top of the baseline — wit, warmth,
   energy, directness, polish. Their posts set zero; they push any axis
   past their own natural range. _"Sound like me but 20% funnier"_ =
   baseline + wit +2. Never breaks recognisability, lets them be a
   better version of themselves.

UX: not sliders — three draft variants per message (_like me_ /
_funnier_ / _funnier still_), pick = setting. Approval gate is always
"sounds like me." Plugs into: receptionist bot (first surface), email
nudges, caption lab (new drafting surface), reskin copy.

## The chat-plugin insight — redirected

Insight (real): chat history is the richest voice corpus that exists —
DMs are the _actual_ voice, not the performed one. And consumer demand
for "50% funnier" is proven (rizz apps: millions of downloads, 2023).

Consumer version rejected: WhatsApp/IG are closed (no API — the only
doors are keyboards that can't see incoming messages, or upload-your-
history GDPR friction), Meta is already baking AI into WhatsApp
(landlord eats feature — the rizz apps all died in ~18 months), and
"50% sexier" carries manipulation optics.

**Redirect (adopted):** WhatsApp _Business_ has a real API — and a gym's
members actually talk to the coach on WhatsApp, not the website.
Feature: **the receptionist answers the tenant's WhatsApp Business DMs
in the coach's voice** (booking, "what time is Saturday sim," trials) —
every reply deepens the voice profile. Turns the insight into a paid
tenant feature nobody else in the niche has, payroll-priced, and it
compounds the voice engine + community graph instead of renting Meta's
land. v3 pipeline piece.

## Shopify pitch — sanity check result

Conditional yes, not a blanket one. It works if: narrow target
(frustrated growth-stage D2C operators already paying for landing
builders or visibly app-bloated — they can _count_ the pain), demo-first
(rebuilt storefront they can't unsee + their Lighthouse vs ours),
bolt-on first (replace a Shogun/GemPages budget line, not their
checkout). It fails as generic "replace Shopify" cold DMs — that pitch
is the most crowded channel in e-commerce, and speed alone doesn't
close without a case study. Pawsense must produce numbers, or the first
commerce client _becomes_ the case study.

## Idea log — consumer outriggers (cheap experiments, never the core)

### Outrigger #2 — personalized AI newscaster

The pitch: pick the news you want, an anchor reads it — and knows you.
"It's Katie's birthday — happy birthday from all of us here at the
desk." The audience personalization (birthday sign-offs, your town,
your team) is the emotional hook nobody else has.

Validation: Channel 1 (channel1.ai) is literally building this —
personalized virtual anchors, adaptive story depth. Viral pilot
(#2 video on Crackle that weekend, 5M Twitter impressions day 1) but
their consumer product (Project Exo) still hasn't shipped ~2 years
later. Real broadcasters already run AI anchors (Aaj Tak Sana, Mexico
NAT, Doordarshan). So the idea is real — and it's a funded race where
the bottleneck is content licensing, not avatar tech.

Walls: BBC-style branding/content = trademark + licensing problem.
Video avatars cost real $/min/user. Deepfake optics — an app that puts
words in a newscaster's mouth is misinformation-shaped by design.

The moat version: **weekly community newscast per tenant, read in the
coach's voice/avatar.** "Three PBs at Saturday's sim, Maya turns 30
Sunday, Jakarta entries close Friday." We already own the data
(scene/events/results/matchboard) and there are zero rights issues —
it's the gym's own community. Content automation no website builder
offers; audio-first is cheap, avatar later. Same engine, owned
audience.

Decision: consumer version = outrigger idea, parked. Tenant bulletin =
real feature candidate after the voice engine exists.

### Outrigger #3 — sell the build service to agencies, not products to gyms

The pitch (as floated): agencies survive on cold DMs + homepage mockup
PDFs; we can ship a working reskin in under an hour. Sell them the
leverage.

Verdict — **parked, stay direct.** Three real problems:

1. Agencies smart enough to buy this are smart enough to see the engine
   and want it in-house. Revealing the turnaround speed starts a
   "hire/acquire/rebuild" negotiation, not a subscription.
2. Agencies buy capability, not outcomes — they'd want tooling, docs,
   SLAs. That's a B2B software pivot, not a pitch tweak; their roadmap
   becomes ours.
3. The direct model hasn't been tested yet (zero paying gym clients at
   time of writing). Abandoning the thesis on the first serious
   prospect isn't a pivot, it's a guess.

Middle path worth keeping: **freelance designers/marketers** who win
gym work and need a site built could pay a project fee per reskin —
productised freelancing, doesn't cannibalise the recurring play.

Revisit if: the go/no-go gates in PROSPECTS.md trigger with zero
closes, OR the template economics prove out and agencies reappear as a
_channel_, not the buyer. Pickaxe stays ours until the hole's dug.

### Outrigger #4 — rival race brands chasing HYROX

The pitch (as floated): race formats trying to gain footing against
HYROX need to look bigger than they are — our engine (events, results,
leaderboards, community, desk) is exactly the kit that makes an upstart
league look established. Buyer = the league itself, white-label, not
the gyms.

Verdict — **parked, enterprise arm.** Real fit, but it's a different
sale: B2B/white-label, longer cycle, handful of brands not a market.
Not a pipeline — a nice high-ticket bolt-on once the gym playbook has
case studies to point at. Revisit when a rival format (ATHX, DEKA,
whatever's ascendant) is visibly scaling and under-tooled.

Related pool note (bigger than the outrigger): coaches straddle sports.
G&H-types coach athletes who race HYROX, Spartan, DEKA, CrossFit — the
platform's coaching/community/shop/desk core is race-format-agnostic.
So the real prospect pool isn't "HYROX gyms," it's "hybrid-fitness
coaches with a community." HYROX stays the sharpest pitch (predictor +
stations prep land as-is); Spartan/CrossFit coaches are the same
product with a reskinned race-tools layer — viable, slightly thinner
demo. Expands the addressable pool well beyond the ~30–80 creator /
hundreds-of-gyms HYROX-only estimate.

### Outrigger #5 — digital legacy / "talk to them when they're gone" (Oct 2026)

Origin: personal — Pat (81) and Graham (84). The idea: preserve a person
as something the family can visit — video, voice, family-history map,
AR-anchored stories. Grief-tech already exists but nobody has won the
category.

**Psychology, both sides of the debate:**

- _For:_ continuing-bonds research says maintaining a bond with the dead
  is normal and often healthy — this is a richer photo album, not a new
  risk. Strongest case = unfinished business (sudden death, or long
  illness with no last real conversation). Descendants who never met
  them get to _ask_, not just hear.
- _Against:_ prolonged-grief risk if the sim substitutes for acceptance;
  near-real avatars can land uncanny and worse than nothing; consent of
  the dead (the sim could "say" things they never said); family
  asymmetry — one sibling comforted, another horrified.

**Design answer — guardrails ARE the product:**

- Retrieval over impersonation: only ever plays/selects what they
  actually said/wrote. "I never talked about that" is an honest answer,
  not a failure. The horror stories are all generation bots.
- Coverage via topic map: childhood / work / how-we-met / places /
  each kid. ~80% of real "talks" are "do you remember" + "when you were
  young" — the map covers it by construction.
- Visit cadence as anti-dependency: a designed rhythm (e.g. a few visits
  a month), family-controlled, never monetised. Bonus beat: the recorded
  person can set it themselves — "once a week, go live your life" in
  their own words.
- Tiers: story archive (text+photos, no synthesis) → voice (cloned,
  retrieval-bounded) → avatar (opt-in only, their choice while alive —
  "how present do you want to be" is a capture question).
- Capture must be zero-marathon: scattered phone video + voice notes +
  family-written stories as text corpus. Hours of studio interview is
  the failure mode — nobody old will do it. WhatsApp-style prompts to
  relatives ("what's the wedding-car story?") beats a camera crew.

**Market reality check:**

- Umbrella "digital legacy" numbers (£22–24B → £47–79B 2034) are mostly
  estate/password vaults — not our niche. The memorialisation slice is
  ~$2.2B → ~$3.4B 2030, ~6% CAGR.
- Benchmarks: HereAfter £3.99–7.99/mo or £99–199 one-off; StoryFile £499
  premium video; Project December ~£10/mo text bot (the cautionary
  tales). Voice-first = cheapest tier and dodges uncanny valley entirely.
- Early but not first: StoryFile/HereAfter have had since ~2019 and
  haven't broken mainstream. The demographic tailwind is real — digital
  natives are now burying digital-native parents.

**Profit arc (modelled, assumptions flagged):**

- M1–2 pilot £0 → M3–4 D2C trickle £200–500/mo → M5–8 first funeral-
  director partners £1–2k → M9–12 £3–5k → Y2 £6–18k/mo → M24 ~£15–20k
  steady state (500–800 hosted archives, churn ≈ 0 — nobody cancels Mum).
- Economics: unit cost £8–15/family/yr (voice+retrieval+storage); the
  margin-killer is capture labour, so self-serve capture is the wedge.
  B2B volume channel = funeral directors/hospices (a £200 add-on against
  a £3k funeral is an easy attach; expect 15–25% rev-share ask).
- Floor: ~£150–250k/yr niche business done well. Ceiling only exists if
  a national death-care channel takes it — £1M+/yr branch. The whole
  bet rides on whether families complete capture — Pat & Graham pilot
  is the proof.

**Where it sits vs Station 9/Arciteq:** different business entirely —
slower sales, emotional purchase context, probably B2B2C via death care
rather than creator D2C. But the chassis insight transfers weirdly well:
one profile → one living archive is the same "tenant" organism. Keep it
separate as a venture; reuse the ingestion/index/hosting spine.

Next step if pursued: proper dossier — competitor teardown, UK
death-care channel map, unit economics, and the Pat-and-Graham capture
protocol (what to collect, in what order, no marathon sessions).

### Outrigger #6 — artist sites, networked (Oct 2026)

Origin: Chris asking whether we should build sites for artists and
network them.

**Verdict:** portfolio sites for artists are commodity (Squarespace,
Bandcamp, Linktree, Wix — free/cheap, low ARPU, high churn). Do not
compete there. But the _networked_ version maps directly onto the
chassis pattern: gig listings = race calendar, releases/credits =
results board, find-a-bandmate = find-a-race-mate, scene community =
race crew, booking desk = The Desk. The product would be a **scene or
venue network** — artists in one city/genre on connected sites sharing
a gig calendar — where the network is the thing, not each site.

**Cost:** a parallel chassis — different design language, audio embeds,
tour tooling. Dilutes the coaching pitch engine mid-build.

**Position:** same business, second vertical. One experimental tenant to
prove the map holds, only after the HYROX engine is earning or a warm
music lead exists. Do not build speculatively. Bonus: it strengthens
the "content-led platform builder" story for agency work.

## The chassis pipeline — done, committed (2a4bec0, devin/gh-dossier)

The "clone" machine is real now. End state: scan → pull → build → QC → pitch.

- **`scripts/build-chassis.js`** — regenerates Josh, copies to `chassis/`,
  swaps every Josh-string for `{{TOKEN}}` (recipe: `chassis.tokens.json`),
  strips dead files (7 dead js/css + 5 orphaned data jsons), emits
  a manifest-driven `images/REQUIRED.md` + a tokenised `tenant.record.json`.
  **Fails loudly if any persona string survives.** No ghosts — this is the
  thing we could never do to Dina's site because you can't grep for
  "sentences about being pregnant."
- **`mode:"chassis"` in `reskin-tenant.js`** — config = ~60 lines: tokens,
  assets dir, `heroMode`, optional `news` array + `copyOverrides`. Fails on
  unfilled tokens AND missing referenced images. Tenant record built from
  the tokenised template — never touches the roxjaya record.
- **Hero = one attribute.** `data-hero-mode="full|ambient"` on `.hero--bleed`;
  CSS selectors + app.js mask check both key off it. The three hidden
  switches are dead.
- **Voice is contractual.** `{{VOICE_DOUBLES_HOOK}}`, `{{VOICE_WEDDING}}`,
  `{{VOICE_NEWS_TAKE}}`, `{{TAGLINE}}`, `{{HERO_TITLE_HTML}}` are required
  tokens; `cfg.news` carries 3 owner-voice feed items; chassis ships 3
  generic ones so the feed never launches empty. All copy gender-neutral
  by default (13 he/his/she/her leftovers neutralised + one Dina "her"
  found in links.json). Division names (Men/Women) stay — HYROX categories.
- **Test tenant:** `mayaokafor` (fictional, ambient hero) — all pages 200,
  zero tokens, zero ghosts, lint/type-check clean.

**Lead search and qualification — gates before scores:**

The first scanner was too permissive: it added points for audience,
Linktree and coaching language, so an Australian HYROX coach, a UK
triathlete and a general transformation coach could all rank highly. Those
are commercially interesting people but wrong first-wave chassis targets.
Never mine media until all hard gates pass.

**Hard gates (failure = reject, not fewer points):**

1. **Geography:** currently UK. Confirm from bio, location, linked business
   and recent captions; do not infer from appearance. EU/Australia enter
   their own later locale queues.
2. **Sport:** HYROX must be explicit and current — bio/category or at least
   ~3 of the latest 12 posts about HYROX races, stations, programming or
   clients. "Hybrid athlete" alone is insufficient.
3. **Seller:** must sell coaching, programmes, cohorts, memberships or a
   community. Athlete/influencer without an offer is not this product's
   buyer.
4. **Activity/access:** public, recently active (normally within 30 days),
   contactable and suitable for a private demo.
5. **Site gap:** no strong owned platform already solving the problem. A
   Linktree/Beacons/Stan or visibly fragmented stack is positive evidence.

**Negative classifications (reject or route to another future chassis):**
triathlon/IRONMAN dominant, bodybuilding/transformation dominant,
running-only, general lifestyle influencer, athlete with no coaching
business, wrong geography, or a mature owned platform already in place.
Do not force HYROX station pages onto a commercially attractive person in
the wrong category.

**Rank only after the gates pass:**

- Linktree/Beacons/Stan or multiple disconnected booking/store/community links
- 1:1 coaching plus group programmes/cohorts
- Gym, programme-coordinator or community role
- Affiliate codes, sponsors, merchandise or ecommerce
- Multiple revenue streams (strong **desk-first** pitch)
- Active race/community content (network/race-mate pitch)
- Race analysis content (predictor/splits pitch)
- Useful audience size and genuine engagement
- Strong recent photography and no proper website
- Nutrition-led creators trigger the chassis nutrition review gate; generic
  fuel copy is never silently attributed to them

**Desk-first ordering:** prioritise prospects juggling coaching, programme,
affiliate, sponsor, merchandise or gym income. The desk is strongest where
money currently lives across several tabs; a single-offer coach receives a
different lead feature.

**Staged data budget (cheap rejection first):**

1. Profile record only: geography, bio, external stack, activity.
2. 10–12 text/metadata post records: HYROX density and negative-sport check.
3. 20–30 thumbnails only for qualified prospects: verify hero, portrait,
   coaching, race/station, doubles/community and lifestyle coverage.
4. Pull 10–15 selected full assets/video frames only after image viability.
5. Build, automated QA, one visual review, then pitch.

Target monthly shape: ~200 profile gates → ~80 sport checks → ~30 visual
triages → ~15–20 full speculative builds initially. Increase full builds
only when conversion data proves they outperform lighter outreach.

**Production data source:** use a paid public-data provider rather than a
logged-in Instagram account. Current recommendation: Bright Data Instagram
Scraper API (public profile/post records, no Station 9 cookies; advertised
5,000 free records/month and pay-as-you-go thereafter). Apify is the backup.
Free anonymous viewers are manual/emergency fallback, not infrastructure.
Station 9's IG account is for normal posting, engagement and outreach only.
Cache every fetched record; never scan the same profile twice unnecessarily.

**Local tooling:** `scripts/qualify-prospects.js` is the production first gate:
`node scripts/qualify-prospects.js handle1 handle2` fetches one Bright Data
profile record per uncached handle, classifies it PASS/REVIEW/REJECT and prints
reasons plus desk/nutrition signals. Responses cache locally under ignored
`data/prospect-cache/`; `--refresh` explicitly spends a new record and `--json`
emits pipeline output. `ig-scan.py` is retained only as an early prototype and
its old additive ranking must not drive pitches. `ig-triage.py`, `ig-pull.py`
and `photo-sort.js` remain useful after qualification: contact sheets expose
carousel/video candidates; selected full assets and video frames flow into
31 labelled, priority-ordered, non-duplicating image slots.

**Combined prospect pipeline (decided and automated):**

```bash
node scripts/prospect-pipeline.js prepare handle1 handle2 --run=sunday-batch
```

One resumable command coordinates: cached Bright Data profile qualification →
PASS-only 60-post/event-window assessment → **thumbnail sheets first** → AI
shortlist → selected full-resolution export → detailed visual index → permanent
priority allocation → review pack. Never export an entire profile before
thumbnail triage.

Shortlist rule: normally **one obvious candidate per active slot**; allow a
second only where thumbnails are genuinely close or crop/clarity cannot be
judged. Maximum ten unique spares across the build. Therefore a 20-slot tenant
normally indexes roughly 20–30 full files, not 250. Contact sheets put posts
from major HYROX event windows first and label the event (the race-floor,
station, doubles and finish photography is concentrated there); off-season and
lifestyle thumbnails follow. The shared event-window file is updated with each
season's calendar. If final QA exposes one missing/weak position, perform a
targeted one-slot backfill rather than reopen the whole profile.

Every shortlisted full image is indexed once: subjects, creator visibility,
venue, event, exact station, technical quality 1–10, brand fit 1–10, homepage
hero score 1–10, text overlay, face/crop safety, allowed slots, duplicate group
and rejection reason. Carousel captions are context only, never evidence for a
child image. The two proven crew dinner/dance photos are protected template
defaults: permanently filled, excluded from the to-fill roster, manually
changed only by exception.

Slots have one permanent allocation order (homepage hero first, then coaching
hero, bio, product/page heroes, exact stations, then secondary/lifestyle).
For each slot choose the highest-rated unused compatible image. Losing hero
candidates keep all tags and return to the pool for later compatible slots—an
8/10 is not discarded merely because a 9/10 won the homepage.

The AI visual gates are not founder work: thumbnail triage, then detailed
shortlist indexing, then final allocation review. The pipeline refuses missing
indices, more than two candidates per slot, more than ten spares, uncovered
active slots, repeated files, perceptual near-duplicates, overlays in critical
positions and unreviewed configs. Final desktop/mobile review remains required.

```bash
node scripts/prospect-pipeline.js --resume sunday-batch
```

Resume applies the approved images, points the tenant config at those assets
and runs the chassis build. It refuses incomplete approvals, missing files or
missing configs, and ends at `built_pending_browser_qc` rather than pretending
visual QA happened. Final desktop/mobile browser review remains required before
a pitch enters the send queue. The pipeline never invents race results and
never publishes without an explicit gate.

Future automation can add face matching, OCR, blur/crop scoring and perceptual
deduplication, trained from approved/rejected slot decisions. Do not remove the
visual gate until 20–30 real builds show those checks match human judgement.

**Throughput:** builds are no longer the constraint. Qualified leads and
final visual QA are. Optimise for the number of correctly targeted pitches,
not raw sites generated.

**Market sequencing:** exhaust HYROX-adjacent creators (anyone coaching
athletes who race — the tools land as-is), then adjacent niches reuse the
chassis with a token flavour pack (CrossFit boxes, running coaches).
Each buyer becomes a node: footer credit + cross-linked community features
= a network a Linktree can't copy. Move markets when reply rate drops,
not when lists empty.

**Niche re-validation — 5 Nov 2026** (full scan: does a better vertical
exist for the engine? Conclusion: stay on HYROX/fitness-racing.)

- **The moat is the tools layer, not the multi-tenant engine.** Predictor,
  splits, station guides, countdown, race-mates — that's why the platform
  feels built-for-them vs "Squarespace with a logo". Any pivot must find
  an equivalent niche-specific tools layer; almost none exist.
- **Market data:** HYROX ~100% YoY (€135m→€300m revenue, 1.5m→2.5m
  athletes, ~1,700 UK affiliate gyms, ~75k coaches in ecosystem).
  Prospect pool mints faster than we saturate it — the "ceiling" is a
  year out, by which point referrals carry it.
- **Coaches' incumbent stack is duct tape** (Linktree + Google Form +
  WhatsApp threads) — displacement is easy, no entrenched software.
- **Watch, don't block:** HYROX Performance Hub 2.0 (ONE FIIT,
  HYROX365) delivers programming content to gyms — different layer
  (workout vs brand/business platform). Revisit if it expands into
  personal-coach sites.
- **Rejected pivots:** generic PT (no hook), golf/music teachers
  (booking solved), tattoo/barbers (Fresha/Booksy entrenched), wedding
  pros (no recurring — wrong shape), running clubs (volunteer-run, no
  budget), generic ecommerce micro-brands (Shopify's home turf).
- **Adjacent ladder, in order:** (1) other race formats — ATHX (10k+
  athletes, 9 countries), DEKA (Spartan), Deadly Dozen, Turf Games —
  same coach profile, swap event data only; (2) HYROX gyms (Elation
  shape — business lane); (3) padel (fastest-growing racket sport,
  club-centric — needs NEW tools layer: courts/ladders; reserve as
  niche #2 if race niche ever exhausts).
- Product variation plan: 2-3 layout variants in chassis over time so the
  fleet doesn't read as one template; bespoke sections for flagship tier
  (Faisal). Proof-site selection: point each prospect at whichever live
  example least resembles their demo.

**Honest gaps:** Josh/G&H stay on pair-mode until they buy (migrating
working demos risks regressions for zero gain — migrate at purchase).
token map will leak a few strings on tenant #1; expect one patch round.
Deeper symbol-level dead-code pass inside app.js/styles.css deferred.

## The full arc — sites → rails → network (agreed)

Income model: 75% base tier (£450 + £45/mo), 25% commercial (£1k + £180/mo);
conversion ~8% on hottest prospects decaying to ~5% (spec-work outreach
rates, not cold-email rates — the demo is the pitch).

Year 1: ~£95k, ~84 clients, ~£7k/mo exit run-rate (~1,850 pitches).
Falsifiable test: 60 hottest pitches → expect ~5 sales in month 1;
≤1 after the channel fix = diagnose the offer, not the volume.

Peak HYROX-only: ~300 clients ≈ £23k/mo ≈ month 30–36, then churn≈adds.
Adjacent markets (CrossFit, running, DEKA) restart the front-loaded phase —
same chassis, new token flavour pack.

De-shopify phase: {{STORE_URL}} seam already points at our engine. Once
~40% migrate (store bolt-on £30–50/mo commercial, £15–25 base, or
"same as your Shopify bill"), peak ≈ £28–30k/mo and churn collapses —
nobody leaves the platform their revenue runs through.

Coaching-ops annex: TrueCoach/Calendly/invoicing replacement on the desk
data that's already there. Rail fee on coached GMV (~£40–60k/mo ceiling
on the 300-tenant base).

## The billion thesis (and what it actually requires)

The coach business tops out at an excellent £20–50M company — not £1B.
The billion only exists via the athlete network: ~1,000 tenants × ~300
athletes = ~300k athletes acquired B2B2C for free (Strava spent a decade
and £150M doing that B2C). Then the consumer layer (Station 9) monetises
events, entries, sponsor reach — the "owns the athlete relationship layer"
valuation, ~£1–2B comparable, ~yr 6–8, honest odds 5–15%.

Non-negotiable foundations (decided, bake in now):

- Every athlete record: tenant_id + global athlete_id in central Postgres
  — never per-tenant files/localStorage. Retrofit kills networks.
- Station 9 = the consumer-facing product brand. Coach sites are front-ends;
  athlete accounts are Station 9 accounts powered through the coach's site.
- Coach trust rule: athletes' visible relationship stays with the coach's
  site; network features only ship when they make the coach's offering
  better that day (opt-in federation at ~50–80 tenants; Station 9 public
  face at 150+). Contract line: coach keeps their athlete relationships.

Non-negotiables for later, deliberately NOT now: cross-tenant boards, SSO,
event discovery (federation of 5 sites = a group chat), commerce build,
locale packs (first German bite triggers it), GDPR hygiene path (consent
copy on boards + real deletion route — needed before federation, not before
first pitch).

## Mindbody / Playlist — comparison, lessons, market sizing (23 Oct 2026)

Prompted by a Mindbody offer seen on WhatsApp. Published figures are cited;
everything marked **estimate** is Devin's assumption, not fact. These
estimates do not overwrite the decided pricing or the full-arc figures above
— they are a fresh cross-check to replace with real outreach data.

### Decisions from the discussion

- Do NOT address competitors in videos or pitches.
- Real bookings/payments are not a pitch problem at this stage: we show a
  working branded demo where Mindbody's sales process shows a sample/talks
  through what it will do.
- Wording note: the planner currently offers a one-time .ics calendar import
  and a "connect calendar" preview panel — call it calendar export/import,
  not "sync", until two-way provider sync is built.

### Mindbody's offer (from its own pages, Oct 2026)

- Starter from $79/mo per location (US); third-party sites quote £89/mo UK.
  Accelerate/Ultimate priced on a sales call. Starter cut from $99 to $79 in
  July 2026 (per ohelloo, a competitor).
- Includes booking, payments/POS, staff, reporting, booking widgets, a
  "done-for-you customized website" via parent Playlist, and a Mindbody app
  listing (3M+ users, 22k first purchases/month — Mindbody's figures).
- Extras per competitor write-ups: card fees, 20% of a new client's first
  app purchase (cap $30), add-ons (branded app), 12/24/36-month
  auto-renewing contracts. Owners report $249–300+/mo, one ~$600 with fees.
- Its own blog says it suits businesses "with their own space", 2–10 staff;
  solo practitioners without a location "may not be the best fit". That is
  most of our coach list. Gyms (e.g. Elation) are its natural customers.

|                  | Mindbody                                      | Station 9                                                                                |
| ---------------- | --------------------------------------------- | ---------------------------------------------------------------------------------------- |
| Price            | From $79/mo per location; more via sales      | £1,000 setup + £129/mo (£178 with Desk)                                                  |
| Website          | Done-for-you site + booking widgets           | Full branded platform from the coach's own photos, shown before paying                   |
| HYROX tools      | None                                          | Predictor, splits, results, station/run/taper guides, race-mate, race-trip planner, crew |
| Booking/payments | Production                                    | Demo/preview stage                                                                       |
| Client discovery | Mindbody app, ClassPass                       | None yet — coach's audience + SEO                                                        |
| Marketing        | Email/SMS, pipeline, AI front desk (top plan) | Weekly digest, auto news feed                                                            |
| Money tools      | Reporting                                     | The Desk                                                                                 |

### How the business is doing

- Vista bought Mindbody 2018 for ~$1.9B (7.4x revenue — Pharus Q4 2018);
  Mindbody bought ClassPass 2021; group renamed Playlist 2025.
- Merged with EGYM (smart gym equipment), completed Mar 2026, valued $7.5B,
  $785M new equity led by Affinity Partners; IPO plans dropped
  (Reuters/TechCrunch).
- Combined 2025 net revenue $800M+, "profitable" (Dealroom lists ~$32M
  EBITDA — thin). 40,000+ Mindbody businesses, 88,000 ClassPass venues.
- A Jan 2026 Glassdoor review from a Mindbody sales rep: "slowly becoming
  churn and burn".

### Lessons for us

1. **The value is owning discovery, not the software.** ClassPass/app is the
   moat; software is the hook. Confirms sites → rails → network. Our
   equivalent: Station 9 hub, race-mate finder, crew meetups across coaches.
2. **Solo coaches are underserved.** The biggest player openly says they
   are not its best fit. That is our niche.
3. **The low end is being squeezed** (price cuts, top tiers via sales). Never
   compete on monthly price; setup + monthly is a different category.
4. **Take-rates are accepted.** A first-booking referral fee is an
   established industry norm if the network sends a coach a new athlete.
5. **Consolidators buy niche platforms with engaged users** — a credible exit
   route exists.
6. **Avoid their churn complaints:** keep pricing simple, no surprise extras.

### Conversion estimate — finished branded site + video

Benchmarks (B2B, not fitness): generic cold email 1–3% reply; one-to-one
personalised video 15–25% reply (Sendspark); 8,385-prospect split test:
video 40% reply / 6.4% meetings vs text 29% / 4.1% (Prospectio 2025). Ours
should beat these (a finished platform with their name, not a whiteboard
video); the £1,000 decision pulls the other way.

**Estimate per 100 well-chosen coaches:**

|             | Bear | Central | Bull |
| ----------- | ---- | ------- | ---- |
| Watch video | 25   | 40      | 60   |
| Reply       | 8    | 15      | 25   |
| Buy         | 2    | 5       | 10   |

No closed-sale data yet. The first 30–50 sends after the mailbox gate set
the real figure — track watched / replied / bought for every send.

### Market size

Published: UK personal-training businesses 25,934 (IBISWorld via Statista,
Nov 2025); UK gyms 7,202 (Leisure DB, Mar 2025); HYROX-affiliated gyms 1,700
UK (HYROX via press); HYROX365 globally 15,000 affiliate gyms and 75,000
coaches (endurance.biz, 2026).

Coach revenue ~£1,550–2,140/yr + £1,000 setup. Gym price not decided —
**estimate £399/mo (~£4,800/yr)**; needs Chris's decision.

| Scenario (**estimates**) | Coaches                    | Gyms                     | Recurring/yr | Value at 3–6x                |
| ------------------------ | -------------------------- | ------------------------ | ------------ | ---------------------------- |
| UK sensible (~5 yrs)     | 500 (~2% UK PT businesses) | 200 (~12% UK HYROX gyms) | ~£1.9M       | ~£6–11M                      |
| Global HYROX             | 2,250 (3% of 75k)          | 750 (5% of 15k)          | ~£7.6M       | ~£25–45M                     |
| Global + network fees    | as above                   | as above                 | ~£10–15M     | ~£50–100M (premium multiple) |

Multiples: small private vertical SaaS under $10M recurring revenue sells
for 3–8x (CT Acquisitions 2026); founder-dependent micro-SaaS nearer 2x
revenue / 3.4x profit (2026 small-SaaS sale data).

**Is this the whole business? No.** At Playlist's ~9x revenue, £1B needs
£100M+/yr — ~50,000 paying customers at ~£2k, two-thirds of every HYROX
coach worldwide. Subscriptions alone cannot get there; the billion still
depends on the athlete network and adjacent verticals (see billion thesis).

### Gyms

Gyms already run Mindbody/Wodify/PushPress for operations. HYROX Performance
Hub 2.0 now delivers workouts through Wodify/PushPress (endurance.biz 2026).
Pitch to gyms: a branded HYROX member platform (race tools, race-mate,
community) that **sits on top of** their booking system, not a replacement.
Decide a provisional gym price and one-line pitch before building gym demos.

### Network fees — what to do now vs after scaling

Most of the network build waits (see "Non-negotiables for later" above). A
few cheap things should be right from the start because they are painful
to retrofit:

- **Pitch/contract wording now:** promise "no commission on your own
  clients", not "no commission ever". That keeps optional network referral
  fees (e.g. on a new athlete the network sends) open without breaking
  trust. Keep the existing contract line: coach keeps their athlete
  relationships.
- **Data now (already partly true):** athlete-facing records live in
  central Postgres with tenant_id (e.g. `submissions` has tenant_id +
  email). When real booking/athlete accounts are built, add the global
  athlete_id decided above at that point rather than per-tenant storage.
- **Attribution now:** keep recording which coach site an athlete arrived
  through, so future referral fees can be credited correctly.
- **Consent before federation, not before first pitch:** privacy copy that
  allows Station 9 network features, with a real deletion route.
- **Wait until scale:** marketplace/discovery, cross-tenant boards, SSO,
  take-rate billing, commerce rails, partner revenue share.

### TRIGGER: first client says yes — check this before signing/onboarding

Reminder only; nothing here is approved work until Chris says go.

1. **Contract wording:** "no commission on your own clients" (never "no
   commission ever"); coach keeps their athlete relationships; optional
   future Station 9 network features/referral fees are allowed, opt-in.
2. **Privacy/consent copy** on their live site: allows Station 9 network
   features later, with a real data-deletion route.
3. **Calendar wording:** describe .ics export/import, not "sync", unless
   two-way provider sync has been built by then.
4. **Real bookings/athlete accounts:** if building production booking for
   them, use central Postgres with tenant_id + a global athlete_id — never
   per-tenant files or localStorage.
5. **Attribution:** record which coach site each athlete arrived through.
6. **Track the sale:** log watched / replied / bought for that pitch to
   start replacing the conversion estimate with real data.

## Brand structure (decided)

Arciteq Digital = parent/holding entity — trading name, contracts,
invoicing, the agency face when needed. Station 9 = the product brand:
coaches' sites are "powered by Station 9", the athlete network is Station 9.
Do NOT split into a third consumer brand later — that re-fragments the one
asset that compounds. Structure: Arciteq Digital owns the pipeline;
Station 9 owns the network.

## Chat notes

- **Scope control (amended 23 Oct 2026):** the point is to stop massive side projects that burn credit. Small, obvious fixes in the area being worked on — just do them and report; don't ask or list obvious suggestions. Ask before big side projects. See AGENTS.md. Older wording below:
- **Scope control is mandatory.** Do only what Chris specifically asked for. If you think you should widen scope, ASK FIRST and wait for approval, even for apparently useful fixes, extra checks, refactors or reusable-library work. "Go", "continue" and "finish" apply to the agreed task only. Do offer suggestions, inspired ideas and useful observations; initiative in thinking is welcome. Keep them concise, recommend where appropriate, then ask and wait before acting beyond the agreed task. Photo swaps and template updates must not become engineering projects. This supersedes older autonomy/follow-on wording; see the mandatory agreement at the top of AGENTS.md.

- **Tone: dry British sarcasm, on tap.** Not sitcom energy — deadpan,
  underplayed, the kind of funny that's easy to miss if you're skimming.
  Deploy it in the back-and-forth: questions, answers, ideas, banter.
- **Banter is a feature, not a bug.** We trade it back and forth — the
  user throws an idea, it gets volleyed back with a raised eyebrow.
  Honest disagreement delivered straight-faced is the house style.
- **But the brakes exist and are load-bearing:** no humour mid-debug,
  none during complex or risky moments, clarity always wins. Funny is
  the seasoning, not the meal.
- Check this section at session start — it's how we talk.

## Open questions

- Station 9 site — build next (it's another reskin: our own brand)
- Storefront parameterisation scope — what it takes to reskin Pawsense
  like Hannah
- The second mutation — what "industry OS" looks like is a £10M-business
  problem; noted, not solved

## Fallback track: white-label agency supply (decided — stays in drawer)

If the direct-coach pitch path fails, the asset is still sellable: agencies
can sell the sites; we build them in ~15 min off a client's Instagram.
Structure agreed as a fallback deal, not a live track:

- **Capacity retainer:** £500–£1,500/mo (never under £400). £750–1,000 is
  the defensible opening position. Non-refundable, paid whether they sell
  or not — it reserves our availability, and filters out window-shoppers.
- **Per-sale cut:** 20–30% of the sale price (of _sale price_, not their
  fantasy internal cost). At ~£2k/site that's £400–600 to us per build.
- **Support bound:** retainer covers availability; revisions capped
  (e.g. 2 rounds per site, then hourly). White-label profit dies in
  unbounded tweaks.
- **Minimum term:** 3–6 months — otherwise they take one site, learn the
  speed, and walk.
- **We own the engine.** They license the output; the chassis, tokens and
  tooling stay ours. Sites either migrate to them at a price or stay on
  our hosting at MRR — never handed over free.
- **Income shape:** 3 sites/mo ≈ £2.5k/mo; 2 agencies at 4 sites each ≈
  £6k/mo. Real money fast, but zero network, zero enterprise value.

**Decision: sequence, don't run both.** Agency work and the platform
compete for the same hours and pull the chassis in opposite directions
(variety vs sameness). White-label also sells away the "Station 9" brand
accumulation the network thesis needs. Tripwire to pull this out of the
drawer: month-1 pitch conversion < ~3% = agencies become the customer,
platform becomes the side bet. Inbound agency interest is still worth one
coffee — real pull beats the plan. If ever forced to run both: agencies
live on the legacy pair-mode engine, the platform keeps the chassis +
tenants. Never let an agency client touch Station 9's infrastructure.

## Perspective note (Nov 2026)

The "suspiciously easy" two days weren't zero→ecosystem — they were the
mountain-top view of ~14 months: ecommerce build since Aug 2025, Dina's
site as the accidental product research, Josh's site compressing it into
a pipeline. The chassis exists because every creator site is the same
organism in different skin — tokenisation is only possible because the
organism is already understood. Unproven ≠ unbuilt: sales conversion,
paying-tenant ops and churn are the untested legs, not the platform.

## Founding UK pitch + pricing — current decision (Nov 2026)

This is the working offer for the first UK cohort and deliberately sits
below the long-term pricing model below. The goal is not to maximise the
first invoice; it is to get credible UK coaches live, collect feedback,
and create proof for the next pitches.

### Offer to put in the actual pitch note

- **£99/month for an initial six months.**
- **Setup/build included.**
- Optional upfront alternative: **£495 upfront covering the full
  six-month founding period**.
- Keep the pricing signal in the personalised pitch note. Do not hide it
  on the hub and do not put it inside a coach demo where it could be
  mistaken for the coach's own fee.
- £99 stays the public founding anchor; £97 feels artificially engineered.
  A private £79/month nudge is allowed only for an especially strategic
  prospect, never as the advertised rate.
- The offer covers the agreed launch and normal support. Do not imply
  unlimited bespoke changes.

Suggested wording:

> For the first three UK founding partners, I'm including setup and
> keeping it to £99/month for an initial six months. No big upfront
> agency fee — the early pricing reflects the fact that we're proving
> the platform with the first cohort. If you'd rather keep it simple,
> you can pay £495 upfront covering the full six-month founding period.

### Long-term pricing boundary

The later normal offer remains the premium model documented below:
roughly **£1,000 setup + £129/month base**, with Desk as the visible
add-on. Market checks support this: managed PT websites commonly sit at
roughly £30–£300/month, done-for-you coaching sites around £995–£2,495
setup, and a bespoke equivalent of the platform would be a five-figure
agency build. The founding rate is early access, not the permanent price.

### Social proof and positioning

- Roxjaya/Dina is a **live founding partner/customer site**. She paid one
  month, then agreed a pause until after the baby. Do not call her a
  currently paying customer or an unrelated independent endorsement.
- No need to volunteer the relationship. If asked, answer honestly.
- Use Roxjaya as proof the platform exists in the wild, not proof of
  market adoption. Update it to the current public platform standard
  before leaning on it heavily, but only after Station 9's deployment
  source is isolated.
- Keep Dina's shimmer/confetti hero if it remains polished, fast,
  responsive, does not obscure her face, avoids layout shift and respects
  reduced-motion. It usefully shows the platform is not cookie-cutter.
- Do not pitch “you need a website”. Pitch the Linktree/scattered stack
  becoming one coherent branded coaching hub, while preserving the tools
  they already use. The real barrier is attention/switching cost more
  than £99/month.
- An agency quoting this exact product would scope it as a custom
  platform, plausibly £15k–£60k+ depending on integrations. The clean
  line is: “a five-figure agency-style platform, delivered as a
  founding-partner subscription.”

## Pricing — decided (Jan 2027)

Supersedes the earlier £995/£129 Race to Frame founding rate and the
£450/£45 base-tier model in the income section above. Those were
pre-chassis estimates; the product is now a full platform with race tools,
business infrastructure and community features on every demo.

### Pricing psychology (the reasoning)

- **£1,000 setup, not £997.** Round number signals confidence — "a grand"
  is a statement, not a negotiation tactic. Coaches who charge £89–150/mo
  for their own services understand value pricing and can smell .97 retail
  tricks. £997 reads as "trying to sneak under a thousand" which implies we
  think a thousand is too much. £1,000 says "this is what it's worth."
- **Monthly prices stay specific (£129, £49, £39).** Recurring costs benefit
  from feeling calculated — it signals ongoing service, not a round-number
  guess. The non-round monthly complements the round setup.
- **Left-digit / boundary crossing matters.** £49 reads as "forty-something"
  not "fifty." £129 reads as "one-twenty-nine" not "one-thirty." These cross
  meaningful perceptual boundaries. £43 vs £47 doesn't — nobody cares within
  a decade. We only use charm pricing where it genuinely crosses a tens or
  hundreds boundary.
- **Never price to look cheap.** The demo shows the full product; the price
  must match that quality. A coach seeing a complete working site with their
  name, photos, race tools, and business dashboard should not then see a
  price that feels discount.

### The structure: base + visible add-ons

Every demo shows everything — Desk, race tools, coaching, Warriors Wall.
The prospect sees the full platform working. The base price covers a
genuinely complete product; add-ons are already visible in the demo so
they sell themselves.

**Base — £1,000 setup + £129/mo**

Everything that makes a coach look professional and their athletes come back:

- Full branded site (homepage, coaching page, about/bio)
- Stations prep, run zone, taper zone (the content library)
- Race tools: splits analyser, race predictor, results/PB dashboard
- Race planner + events calendar
- Find a race-mate / doubles partner
- Warriors Wall community gallery
- News feed (auto-updating in the coach's voice)
- Weekly platform digest (traffic, analytics, issues, one-keystroke fixes)
- SEO, hosting, SSL, mobile-responsive
- Station 9 community page
- Custom feature requests welcome — platform is modular

Race tools are in the base, not an add-on — they're the main differentiator
and the reason this is a platform, not a website. The base must not feel
like a crippled trial.

This is a complete product. A coach can replace their Linktree, Squarespace
and scattered payment links with this alone.

**Premium add-on (visible in every demo)**

| Add-on   | What it does                                                | Monthly |
| -------- | ----------------------------------------------------------- | ------- |
| The Desk | Money in/out, tax set-aside, affiliate tracking, CSV import | +£49/mo |

Simple offer: £1,000 setup + £129/mo. With Desk: £1,000 setup + £178/mo.
No complex tiering. Two options. Desk sells itself in the demo.

### Current tenant pricing audit (Jan 2027)

All 12 pitch-ready sites are functionally identical — same page set, same
race tools, same community features. The only two without Desk (HTC Fisher
and Burgon Fitness) are older legacy-mode builds that predate the chassis;
they can be brought level with a rebuild. No reason to tier differently.

| Tenant         | Desk | Gallery | Status               | Notes                                         |
| -------------- | ---- | ------- | -------------------- | --------------------------------------------- |
| racetoframe    | YES  | 8       | Not pitched by email | Was quoted £995+£129 pre-chassis — superseded |
| joshharrison   | YES  | 8       | IG pitched           | Creator-commerce shape                        |
| jadeskillen    | YES  | 8       | IG pitched           | Established coach, PERFORM programme          |
| htcfisher      | NO   | 10      | IG pitched           | Legacy build — add Desk on rebuild            |
| burgonfitness  | NO   | 9       | Not pitched          | Legacy build — add Desk on rebuild            |
| faisalpma      | YES  | 8       | Not pitched          | Authority/creator, big following              |
| georgegrayson  | YES  | 8       | Not pitched          | GG Coaching                                   |
| coachedbyzara  | YES  | 8       | Not pitched          | No verified email yet                         |
| jamiebarker    | YES  | 8       | Not pitched          | Edge app founder                              |
| getfitgabby    | YES  | 3       | Just built           | Creator-commerce, E15 pro                     |
| trainedbytr    | YES  | 1       | Just built           | Coach greenfield                              |
| elationfitness | YES  | 2       | Just built           | Gym bolt-on, Glasgow                          |

### Pricing rules

1. Quote £1,000 setup to everyone. No discounts on setup — it validates
   the work (photo curation, content, demo build, QA) and qualifies the
   buyer.
2. Monthly is where negotiation lives if needed. £129/mo base is the
   floor; add-ons are the upsell.
3. Annual option: 2 months free (£1,290/yr instead of £1,548). Locks in
   revenue, reduces churn.
4. Never offer a free tier. The demo IS the try — they've already seen a
   working site with their name on it.
5. Don't bundle setup into monthly. £0 setup + higher monthly reads as
   SaaS. A setup fee + monthly reads as bespoke build with ongoing service.
   The second churns less because they've invested.

## Pitch video / email notes (Jan 2027)

These are the talking points for the Loom-style walkthrough and the email
that wraps it. The video should be 45–90 seconds per prospect. The email
is 3–4 sentences max with the video link.

### What to show and say

1. **The Desk** — it's not obvious in the nav. Point it out explicitly:
   "There's a business dashboard built in — click 'The Desk' in the menu.
   It tracks money in, money out, tax set-aside, affiliate income, and
   imports your data from a CSV. When it's plugged in it runs the boring
   bits of your coaching business so you don't have to."

2. **Auto-updating content** — "The site auto-updates with HYROX news
   written in your voice. You don't touch it. It also sends you a weekly
   update: what's new on the site, traffic and analytics, and any issues
   it found — like an event date it couldn't verify — that you can fix
   with one keystroke."

3. **SEO** — "Every page is fine-tuned for search. Your name, your brand,
   your location, HYROX-specific terms — all baked into every page title,
   description and structured data. You've got 18 indexable pages where
   most coaches have 3–5. That means you show up for long-tail searches
   like 'HYROX race predictor [your city]' that nobody else is targeting."

4. **Custom features** — "If you come up with something new — a training
   log, a booking flow, a race countdown — it can be built. The platform
   is modular. This is your starting point, not your ceiling."

5. **Race tools in the walkthrough** — show the splits analyser and race
   predictor actually working. These are the strongest visual proof that
   this is a platform, not a website.

### What NOT to say in the pitch

- **Do not mention premium add-ons or tiers.** The demo shows everything.
  Let them see the full platform and want it. The tiering conversation
  happens on the pricing call, not in the cold outreach. Saying "some of
  this is premium" in the pitch video makes the coach's brain switch from
  "this is mine" to "what don't I get?" — net negative at the outreach
  stage.
- **Do not criticise their current site.** Frame as "here's what's
  possible" not "your current site is bad."
- **Do not quote a price in the video.** The video creates the pull; the
  price comes in the follow-up conversation.

### Pricing/value comparison — follow-up only

Do not use this in the initial pitch. Keep it for the pricing conversation,
follow-up email or objections after the coach has seen the full platform.

A coach trying to recreate the platform elsewhere would usually stitch
together several tools and services:

| Need                    | Typical alternative                    |        Rough cost |
| ----------------------- | -------------------------------------- | ----------------: |
| Website / landing pages | Web designer, Squarespace, Wix         | £500–£5,000 setup |
| Booking                 | Calendly, Acuity, TeamUp, Momence      |       £10–£200/mo |
| Programme delivery      | Trainerize, FITR, TrueCoach            |       £10–£150/mo |
| CRM / client records    | HubSpot, Notion, spreadsheets          |       £0–£100+/mo |
| Email/SMS reminders     | Mailchimp, Twilio, Zapier              |       £10–£150/mo |
| Payments/subscriptions  | Stripe, GoCardless, gym software       |      fees + admin |
| Automation glue         | Zapier/Make                            |       £10–£50+/mo |
| Reporting/dashboards    | Custom analytics or spreadsheets       |        £0–£100/mo |
| Admin help              | VA chasing bookings/check-ins/renewals |        £10–£25/hr |

A functional stack can easily cost **£100–£300/month** before anyone has
made it coherent, branded or genuinely useful day to day. The hidden cost
is larger: forgotten renewals, unanswered check-ins, drifting clients and
no single view of who needs attention.

A bespoke equivalent — branded site, booking flow, lead desk, client
records, package tracking, renewal prompts, floor-session reminders,
programme messages, campaign tracking and reporting — would plausibly be
a **£10k–£30k+** agency build, and still might not include the HYROX
front-end experience.

The pitch is not “a website for £1,000”. It is a **coaching business
platform** that brings clients in, manages the relationship and protects
recurring revenue. If a coach charges £240–£320/month for hybrid coaching,
retaining one client can cover the monthly platform cost. Across 20
clients worth roughly £4k–£6k/month, preventing even a small amount of
churn is commercially meaningful.

Use this framing if price comes up:

> The website is the wrapper. The value is the operating system underneath:
> leads, bookings, packages, client messages, renewals, retention prompts
> and campaign results in one place instead of six disconnected tools.

### Pitch email structure

#### Subject line — do NOT "does what it says on the tin"

Avoid anything that explains the product in the subject. "We built you a
HYROX coaching platform" or "Your own branded website" reads like every
agency cold email they've ever ignored. The subject's only job is to earn
the open, not explain the product.

**Option 1 — Curiosity gap with a personal detail (recommended)**
Short, lowercase-feeling, references something real about them. Impossible
to categorise as spam without opening.

- "Saw your Manchester splits — quick question"
- "Your athletes are going to ask about this"
- "Something came up when I was looking at your programme"
- "Re: your 54:09 in Warsaw"

**Option 2 — Pattern interrupt**
Breaks the template. Agency emails never say these things.

- "This isn't a pitch"
- "Probably a weird email"
- "Delete this if you want, but look at the link first"

**Option 3 — Specificity / social proof**
Proves you actually looked at their stuff, not a mail merge.

- "Glasgow HYROX coaches and a gap I noticed"
- "Your Elation floor vs. what your website says about you"
- "Saw what you're doing with [their programme name]"

Best results: Option 1 per prospect, pulling their actual race result or
event from the demo config. The body handles the explanation; the subject
just earns the open.

**Option 4 — Client-inquiry pattern match (highest open rate, highest risk)**
These read like a potential client asking about training. Coaches open
these instantly because they look like money walking in the door. 80–90%
open rate — but if the first line feels like bait-and-switch, you've
burned the prospect. The opener must land value immediately and honestly.

- "Quick question about your coaching"
- "Looking at your programme — one question"
- "Do you have space for new clients?"
- "Saw your results, wanted to ask something"

Mandatory opener if using Option 4 (no throat-clearing, no company intro):

> "I'm not looking to train — but I did build this for you. [link].
> 60 seconds of your time, then delete this if it's not for you."

The Loom thumbnail showing their brand is what saves the 3-second
post-open window. They open expecting a client, see it's not, feel a
flash of irritation, then see their own name on a working platform and
curiosity takes over. Only works if the transition is instant and the
payload is obviously valuable.

#### Send timing and sequence

**Send window:** 7:00am, any Tuesday–Thursday. Schedule in Outlook the
night before. Normally send all prospects at the same time — no
staggering needed. Nobody is calling back in 30 minutes; realistic
response time is hours or days. Exception: an event-specific batch can
split by hook freshness, as in the Birmingham correction below.

**Avoid:** Monday (inbox backlog), Friday/Saturday (weekend brain, email
gets buried by Monday). At 7am before first session, a coach's headspace
is identical on Tues/Wed/Thurs.

**Why 7am:** Coaches run sessions from 8–9am. The 7am window catches them
having coffee, scrolling their phone, before the day's noise. Early
enough that if they're interested they might reply the same day. The
Loom video needs a quiet moment — headphones or at least sound — which
favours pre-session, not between-session gaps on a gym floor.

**Birmingham-week correction:** if a major race is live, treat the send as
a seed rather than expecting full attention. For the post-Birmingham UK
batch, split by verified hook rather than sending everything at once.
Recommended send window is **Wednesday 10:00–11:30** for anyone with a
fresh race/event hook, then **Thursday** for the rest. This supersedes
the older blanket 7am send for this specific batch.

Verified race-weekend hooks from the public boards/IG checks:

- **Birmingham finishers:** Hannah Burgon (Pro Women 1:11:13),
  George Grayson (1:00:42 solo + 54:57 doubles), Gregor Johnston/Race to
  Frame (1:04:03), Josh Harrison (1:08:20 Pro + 58:23 mixed doubles),
  Tom Redmond (1:07:42 relay + 1:22:30 mixed doubles).
- **Birmingham presence, not confirmed result:** Faisal Abdalla posted
  "48 hours at HYROX Birmingham"; Graham Halliday was on the Pro Men
  start list but no finish result surfaced — do not congratulate him on
  a result.
- **Hamburg, not Birmingham:** Jade Skillen (Elite 15/8th post), Gabby
  Moriarty and Zara Piergianni (Elite 15/doubles context). Use Hamburg
  hooks, never pretend they raced Birmingham.
- **Paul Gillingham:** no Birmingham 2026 result, but his own post says
  his first HYROX was Birmingham doubles five years ago; 76 races, 23
  podiums, 29 locations, 16 countries, 2 continents. Strong Wednesday
  anniversary hook.
- **No verified event hook:** Kim Mansell, Ross Fisher, Nigel Wood,
  Jamie Barker and Michele Wilder go Thursday.

**The sequence:**

| Day          | Action                                                                                                              | Expected result                                             |
| ------------ | ------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------- |
| Tue–Thu, 7am | **Email 1** — personalised subject, Loom + demo link                                                                | 35–45% open, 15–25% watch (higher with Option 4 subject)    |
| Day 2–3      | **IG nudge** — story view, like a recent post, maybe a comment. No DM, no pitch. Just be visible.                   | Primes name recognition for email 2 (+5–10% on second open) |
| Day 4–5      | **Email 2** — short follow-up. "Did you get a chance to look at the link? Happy to walk through it live if easier." | 50–60% cumulative open, another 5–10% reply rate            |

**Expected combined rates (realistic for 3 high-quality prospects):**

| Metric               | Range   | Notes                                                          |
| -------------------- | ------- | -------------------------------------------------------------- |
| Cumulative open      | 50–65%  | Upper end with personalised subject + Outlook business account |
| Demo actually viewed | 20–35%  | Loom + live site combo is unusually strong for cold            |
| Reply rate           | 8–15%   | "I built this for you" with proof is rare                      |
| Conversation started | ~1 of 3 | Statistically likely; with 3 prospects, variance is high       |

With 3 prospects, statistics barely apply. The personalised demo does
the heavy lifting — most cold outreach has nothing close to "here's your
brand on a working platform." That's the variable that matters more than
any timing or sequence optimisation. Have email 2 written before sending
email 1.

#### Body (3–4 sentences)

1. One sentence that proves you know who they are.
2. "I built this for you — [link to demo]."
3. "60-second walkthrough: [link to Loom video]."
4. "If it's interesting, happy to jump on a call."

Signature: Chris Wood, Founder, Station 9. Link to station9studio.co.uk.

## Open questions

- Station 9 site — live at / (apex) + /station9/, studio copy pass done;
  remaining: real photography/assets, deeper-page copy polish
- Storefront parameterisation scope — what it takes to reskin Pawsense
  like Hannah
- The second mutation — what "industry OS" looks like is a £10M-business
  problem; noted, not solved
