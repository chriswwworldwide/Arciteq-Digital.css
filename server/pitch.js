// server/pitch.js
// Pitch video pages: view/watch telemetry for cold-outreach videos.
// POST /api/pitch-event records view/play/progress/cta events to Postgres
// (pitch_events, created lazily) and emails PITCH_NOTIFY_TO on the events
// that matter for follow-up timing (first view, play, complete).
// GET /pitch-views requires an admin header key for the per-slug summary.

import express from "express";
import { timingSafeEqual } from "node:crypto";
import { createRateLimiter } from "../src/submissions.js";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { dbQuery } from "../db.js";
import { sendAlertEmail } from "./email.js";

const pitchRoot = path.join(
  path.dirname(fileURLToPath(import.meta.url)),
  "..",
  "pitch",
);

const VALID_EVENTS = new Set([
  "view",
  "revisit",
  "play",
  "progress",
  "watch",
  "complete",
  "cta_demo",
  "cta_reply",
  "site_visit",
  "page_view",
]);
// Email is a sampled alert, not the ledger: everything still logs to the
// table, but only high-signal events hit the inbox. PITCH_EMAIL_EVENTS can
// widen/narrow the set without a code change.
const EMAIL_EVENTS = new Set(
  (process.env.PITCH_EMAIL_EVENTS || "view,revisit,complete,cta_reply")
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean),
);
const SELF_IPS = (
  process.env.PITCH_SELF_IPS ||
  "152.233.29.1,152.233.29.2,152.233.29.4,152.233.29.5"
)
  .split(",")
  .map((s) => s.trim())
  .filter(Boolean);
// Entries ending ".*" match the whole prefix — home IPs rotate inside an
// ISP range, so "195.149.*" stays valid across DHCP churn.
const isSelfIp = (ip) =>
  SELF_IPS.some((s) =>
    s.endsWith(".*") ? ip.startsWith(s.slice(0, -1)) : s === ip,
  );
const isSelfVisitor = (ip, ua) =>
  isSelfIp(ip) || /selftest|probe-check/i.test(ua);

// Automation/tooling UAs get no log row and no alert — verification curls,
// recording probes and uptime checks otherwise look like real prospect
// activity and fire false "came back" emails.
const BOT_UA =
  /bot|crawler|spider|preview|headless|slurp|curl|wget|httpie|python|go-http-client|okhttp|postman|insomnia|undici|axios|node-fetch|lighthouse|pingdom|uptime|selftest|probe-check/i;

// Behind Cloudflare/Railway the socket IP is the proxy edge; the real client
// is in CF-Connecting-IP (or X-Forwarded-For first hop).
const realIp = (req) => {
  const cf = cleanStr(req.headers["cf-connecting-ip"], 60);
  if (cf) return cf;
  const fwd = cleanStr(req.headers["x-forwarded-for"], 200);
  if (fwd) {
    const first = fwd.split(",")[0].trim();
    if (first) return first.slice(0, 60);
  }
  return cleanStr(req.ip || "", 60);
};

const PORTFOLIO_PAGES = new Map([
  ["portfolio", { path: "/portfolio.html", label: "Chris Wood's portfolio" }],
  ["portfolio-portswigger", { path: "/portfolio-portswigger.html", label: "the PortSwigger portfolio" }],
  ["portfolio-yougov", { path: "/portfolio-yougov.html", label: "the YouGov portfolio" }],
  ["portfolio-electric-twin", { path: "/portfolio-electric-twin.html", label: "the Electric Twin portfolio" }],
  ["chris-wood", { path: "/chris-wood.html", label: "the general portfolio" }],
  ["portfolio-polyai", { path: "/portfolio-polyai.html", label: "the PolyAI portfolio" }],
  ["portfolio-mindtheproduct", { path: "/portfolio-mindtheproduct.html", label: "the Mind the Product portfolio" }],
  ["portfolio-stacks", { path: "/portfolio-stacks.html", label: "the Stacks portfolio" }],
  ["portfolio-aifind", { path: "/portfolio-aifind.html", label: "the AI Find portfolio" }],
  ["chris-wood-portfolio-t-magazine", { path: "/chris-wood-portfolio-t-magazine.html", label: "the T Magazine Hong Kong portfolio" }],
]);

const PORTFOLIO_TARGETS = new Map([
  ["#editorial-work", "Editorial work section"],
  ["#voice-system", "Voice system section"],
  ["#platform", "Platform section"],
  ["https://www.scmp.com/magazines/post-magazine/long-reads/article/3247902/how-ai-development-fostered-digital-sweatshop-and-why-it-matters-technologys-future", "AI digital sweatshop feature"],
  ["https://www.scmp.com/magazines/post-magazine/long-reads/article/3230746/quantum-computing-could-give-ai-rocket-fuel-it-needs-become-transformative-its-not-there-yet", "Quantum computing feature"],
  ["https://www.scmp.com/magazines/post-magazine/long-reads/article/3200976/ai-rewriting-rules-creativity-what-does-mean-human-imagination", "AI and creativity feature"],
  ["https://www.scmp.com/author/chris-wood", "Bylined writing archive"],
  ["https://roxjaya.com/roxjaya/news.html", "Roxjaya voice and news example"],
  ["https://roxjaya.com/roxjaya/", "Roxjaya coaching website"],
  ["https://www.station9studio.co.uk/", "Station 9 interactive builder"],
  ["https://www.station9studio.co.uk/faisalpma/", "Faisal PMA concept demo"],
  ["https://pawvigil.com/", "PawVigil store"],
  ["https://pawvigil.com/index.html", "PawVigil store"],
  ["https://www.linkedin.com/in/chris-wood-26a753347", "LinkedIn profile"],
  ["#fit", "Advert fit section"],
  ["#worked-example", "Worked example section"],
  ["https://gaia.co.uk/systems/electric-underfloor-heating/gaia-decoupling-membrane-system-onto-concrete-subfloor/", "Gaia concrete-subfloor source page"],
  ["https://gaia.co.uk/systems/electric-underfloor-heating/gaia-decoupling-membrane-system-onto-timber-subfloor/", "Gaia timber-subfloor source page"],
  ["https://gaia.co.uk/systems/electric-underfloor-heating/", "Gaia electric underfloor heating source page"],
  ["https://www.specificationonline.co.uk/articles/2020-03-12/gaia/gaia-underfloor-heating-launches-decoupling-membrane-and-heating-cable-system-to-the-projects-market-", "Gaia launch release source"],
  ["#archive", "Post Magazine archive section"],
  ["#commercial", "POST EDIT commercial partnerships section"],
  ["#launches", "Seven magazine launches section"],
  ["#ninety-days", "First 90 days section"],
  ["https://www.scmp.com/magazines/post-magazine/fashion/article/2176910/dressing-picasso-and-warhol-art-and-fashion-collide", "Dressing up for Picasso and Warhol (Bologna shoot)"],
  ["https://www.scmp.com/magazines/post-magazine/fashion/series/3255239/2024-fashion-issue", "The 2024 Fashion Issue"],
  ["https://www.scmp.com/magazines/post-magazine/fashion/series/3193535/fall-2022-fashion-issue", "Fall 2022 Fashion Issue"],
  ["https://www.scmp.com/magazines/post-magazine/fashion/article/3193550/return-elegance-and-glamour-polished-empowering", "Balenciaga couture & Truman Capote's swans"],
  ["https://www.scmp.com/magazines/post-magazine/fashion/article/3205541/fashion-designer-simone-rocha-her-antique-jewellery-top-hong-kong-finds-skincare-picks-and-favourite", "Simone Rocha profile"],
  ["https://www.scmp.com/magazines/post-magazine/fashion/article/3209375/take-piece-aman-you-head-aman-essentials-its-new-skincare-line-popularity-hospitality-brand-and", "Aman Essentials skincare launch"],
  ["https://www.scmp.com/magazines/post-magazine/design-interiors/article/3212020/hong-kong-beachfront-home-curvy-calming-and-ready-future-needs-its-young-family", "Bean Buro Repulse Bay residence"],
  ["https://www.scmp.com/magazines/post-magazine/design-interiors/article/3162773/how-seeing-1960s-avant-garde-project", "Benny Lee on Archigram"],
  ["https://www.scmp.com/magazines/post-magazine/design-interiors/article/3155436/why-tokyo-sushi-bar-star-exhibit-m-museum", "Shiro Kuramata's Kiyotomo at M+"],
  ["https://www.scmp.com/magazines/post-magazine/design-interiors/article/3213704/simplest-dumbest-materials-how-art-gallery-conversion-painted-matt-silver-stands-out-blending", "Kiang Malingue silver gallery conversion"],
  ["https://www.scmp.com/magazines/post-magazine/design-interiors/article/3240049/alchemy-alexander-lamont-designer-whos-reimagined-luxury-sophisticated-casual-era-seen-mandarin", "Alexander Lamont at Mandarin Oriental HK"],
  ["https://www.scmp.com/magazines/post-magazine/series/3199114/art-issue-2022", "The Art Issue 2022"],
  ["https://www.scmp.com/magazines/post-magazine/arts-music/article/3223899/how-poetics-space-gaston-bachelard-changed-hong-kong-contemporary-artists-life", "Tap Chan on The Poetics of Space"],
  ["https://www.scmp.com/magazines/post-magazine/arts-music/article/3186603/how-scandinavian-artist-olafur-eliassons-large", "Nelson Chow on Olafur Eliasson"],
  ["https://www.scmp.com/magazines/post-magazine/arts-music/article/3213903/pi-li-head-art-tai-kwun-hong-kong-studying-fine-arts-beijing-taking-film-cannes-festival-and", "Pi Li profile (Tai Kwun)"],
  ["https://www.scmp.com/magazines/post-magazine/arts-music/article/3213884/11-must-see-exhibitions-during-hong-kongs-art-basel-week-resilience-voices-ukraine-hkwalls-street", "11 must-see Art Basel HK exhibitions"],
  ["https://www.scmp.com/magazines/post-magazine/travel/article/3261365/best-luxury-accommodation-bhutan-thimphu-paro-punakha-and-gangtey-valley", "Luxury lodges in Bhutan"],
  ["https://www.scmp.com/magazines/post-magazine/travel/article/3223510/5-best-japanese-inns-or-ryokans-traditional-temple-stay-monks-six-star-ski-resort-24-hour-service", "Japan's contemporary ryokans"],
  ["https://www.scmp.com/magazines/post-magazine/travel/article/3184328/lake-como-villa-once-hosted-winston-churchill-now", "Passalacqua Lake Como villa hotel"],
  ["https://www.scmp.com/magazines/post-magazine/travel/article/3182929/chef-samuel-lee-sum-being-hongkonger-paris-passing", "Chef Samuel Lee Sum at Shangri-La Paris"],
  ["https://www.scmp.com/magazines/post-magazine/travel/article/3251909/bad-night-good-night-train-low-points-and-highlights-planet-friendly-tour-europe-rail", "Good Night Train European rail tour"],
  ["https://www.scmp.com/magazines/post-magazine/food-drink/article/3208232/5-top-drinks-trends-2023-extra-dirty-martinis-classic-cocktails-grower-champagne-are-and-lets-forget", "Lorenzo Antinori on drinks & grower champagne"],
  ["https://www.scmp.com/magazines/post-magazine/food-drink/article/3204384/best-new-restaurants-worst-closures-2022-and-talk-town-hong-kong-year-two-halves-diners-and-owners", "Charmaine Mok on HK fine dining"],
  ["https://www.scmp.com/magazines/post-magazine/food-drink/article/3264208/what-washoku-japanese-cuisine-unesco-heritage-list-it-depends-who-you-ask", "Japanese washoku culinary heritage"],
  ["https://www.scmp.com/magazines/post-magazine/food-drink/article/3203514/i-believe-sensory-power-music-ryuichi-sakamoto-translating-essence-krug-champagne-symphonic-score", "Ryuichi Sakamoto on Krug champagne score"],
  ["https://www.scmp.com/magazines/post-magazine/food-drink/article/3227137/asias-best-sommelier-della-tang-shenzhens-ensue-her-meteoric-rise-wine-industry-and-why-its", "Asia's Best Sommelier Della Tang"],
  ["https://www.scmp.com/magazines/post-magazine/fashion/article/3187677/post-edit-ndeg1-de-chanel-skincares-magic-lies-red", "POST EDIT: N°1 de Chanel"],
  ["https://www.scmp.com/magazines/post-magazine/arts-music/article/3199154/inside-hong-kong-palace-museums-astonishing-first-special-exhibition-one-fit-king", "POST EDIT: Hong Kong Palace Museum"],
  ["https://www.scmp.com/magazines/post-magazine/long-reads/article/3244316/post-edit-cathay-cargo-leads-world-fast-and-safe-air-transport-goods", "POST EDIT: Cathay Cargo"],
  ["https://www.scmp.com/presented/lifestyle/topics/towards-sustainable-world/article/3166989/china-left-behind-children", "HSBC open-access feature"],
]);

const VALID_SLUGS = new Set([
  "marcdean",
  "faisalpma",
  "jadeskillen",
  "elationfitness",
  "underdog",
  "aceperformance",
  "michelewilder",
  "joshharrison",
  "coachedbyzara",
  "trainedbytr",
  "jamiebarker",
  "getfitgabby",
  "paulgillingham",
  "georgegrayson",
  "coachedbykim",
  "racetoframe",
]);

let tableReady = false;
let wideColumns = true; // assume path/secs exist until proven otherwise
async function ensureTable() {
  if (tableReady) return true;
  try {
    await dbQuery(
      `CREATE TABLE IF NOT EXISTS pitch_events (
        id BIGSERIAL PRIMARY KEY,
        slug TEXT NOT NULL,
        event TEXT NOT NULL,
        pct INTEGER,
        session_id TEXT,
        ua TEXT,
        ip TEXT,
        path TEXT,
        secs INTEGER,
        created_at TIMESTAMPTZ NOT NULL DEFAULT now()
      )`,
    );
    try {
      await dbQuery(
        `ALTER TABLE pitch_events
          ADD COLUMN IF NOT EXISTS path TEXT,
          ADD COLUMN IF NOT EXISTS secs INTEGER`,
      );
    } catch {
      // Table likely owned by another role/service — writes still land
      // without the newer optional columns.
      wideColumns = false;
    }
    tableReady = true;
    return true;
  } catch {
    return false;
  }
}

async function logEvent({
  slug,
  event,
  pct = null,
  sessionId = null,
  ua = null,
  ip = null,
  secs = null,
  path = null,
}) {
  const base = [slug, event, pct, sessionId, ua, ip];
  if (wideColumns) {
    try {
      await dbQuery(
        "INSERT INTO pitch_events (slug, event, pct, session_id, ua, ip, secs, path) VALUES ($1,$2,$3,$4,$5,$6,$7,$8)",
        [...base, secs, path],
      );
      return;
    } catch (err) {
      if (
        String(err?.code) === "42703" ||
        /column .* does not exist/i.test(String(err?.message))
      ) {
        wideColumns = false;
      } else {
        return;
      }
    }
  }
  await dbQuery(
    "INSERT INTO pitch_events (slug, event, pct, session_id, ua, ip) VALUES ($1,$2,$3,$4,$5,$6)",
    base,
  ).catch(() => {});
}

function cleanStr(v, max = 120) {
  return String(v ?? "")
    .replace(/[\r\n\t]+/g, " ")
    .trim()
    .slice(0, max);
}

async function notify({ slug, event, pct, self = false }) {
  const to = cleanStr(
    process.env.PITCH_NOTIFY_TO || "chriswworldwide@outlook.com",
  );
  if (!to) return;
  const label =
    {
      view: "opened the pitch page",
      revisit: "came back to the pitch page",
      play: "started the video",
      progress: "video progress",
      complete: "watched to the end",
      site_visit: "visited your live platform",
      cta_demo: "tapped Explore your live platform",
      cta_reply: "tapped reply to Chris",
    }[event] || event;
  const body = [
    `Prospect: ${slug}`,
    `Event: ${label}`,
    pct !== null ? `Progress: ${pct}%` : null,
    `Time: ${new Date().toISOString()}`,
    "",
    `Page: https://www.station9studio.co.uk/pitch/${slug}/`,
  ]
    .filter(Boolean)
    .join("\n");
  const result = await sendAlertEmail({
    to,
    subject: `${self ? "TEST · " : ""}Pitch: ${slug} ${label}`,
    body,
  });
  if (!result?.ok)
    console.warn(`[pitch-alert] ${slug} ${event} send failed:`, result);
}

async function notifyViaWeb3Forms({ slug, event, pct, self = false }) {
  const key = cleanStr(process.env.PITCH_WEB3FORMS_KEY);
  if (!key) return false;
  const label =
    {
      view: "opened the pitch page",
      revisit: "came back to the pitch page",
      play: "started the video",
      progress: "video progress",
      complete: "watched to the end",
      site_visit: "visited your live platform",
      cta_demo: "tapped Explore your live platform",
      cta_reply: "tapped reply to Chris",
    }[event] || event;
  try {
    const r = await fetch("https://api.web3forms.com/submit", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        access_key: key,
        subject: `${self ? "TEST · " : ""}Pitch: ${slug} ${label}`,
        from_name: "Station 9 pitch tracker",
        message: `Prospect: ${slug}\nEvent: ${label}\n${pct !== null ? `Progress: ${pct}%\n` : ""}Time: ${new Date().toISOString()}\n\nhttps://www.station9studio.co.uk/pitch/${slug}/`,
      }),
      signal: AbortSignal.timeout(8000),
    });
    return r.ok;
  } catch {
    return false;
  }
}

async function notifyViaNtfy({ slug, event, pct, self = false }) {
  const topic = cleanStr(process.env.PITCH_NTFY_TOPIC, 80);
  if (!topic) return false;
  const label =
    {
      view: "opened the pitch page",
      revisit: "came back to the pitch page",
      play: "started the video",
      progress: "video progress",
      complete: "watched to the end",
      site_visit: "visited your live platform",
      cta_demo: "tapped Explore your live platform",
      cta_reply: "tapped reply to Chris",
    }[event] || event;
  try {
    const r = await fetch(`https://ntfy.sh/${encodeURIComponent(topic)}`, {
      method: "POST",
      headers: {
        Title: `${self ? "TEST · " : ""}Pitch: ${slug} ${label}`,
        Priority: event === "complete" ? "4" : "3",
        Tags: event === "complete" ? "eyes,fire" : "eyes",
      },
      body: `${pct !== null ? `Progress: ${pct}%  ` : ""}https://www.station9studio.co.uk/pitch/${slug}/`,
      signal: AbortSignal.timeout(8000),
    });
    return r.ok;
  } catch {
    return false;
  }
}

export function createPitchRouter({ adminApiKey }) {
  const router = express.Router();
  const recentSiteVisits = new Map(); // `${slug}:${ip}` -> last-pinged ms
  const eventLimiter = createRateLimiter({ max: 90, windowMs: 600000 });
  const notifications = new Map();
  let quotaStart = Date.now(),
    notificationCount = 0;
  router.use(
    "/api/pitch-event",
    (req, res, next) => {
      if (req.method !== "POST") return next();
      if (!eventLimiter.check(req.ip || req.socket.remoteAddress).ok)
        return res.set("Retry-After", "600").status(429).json({ ok: false });
      const origin = req.get("origin");
      if (req.get("sec-fetch-site") === "cross-site")
        return res.status(403).json({ ok: false });
      if (origin) {
        try {
          const url = new URL(origin);
          if (
            url.origin !== `${req.protocol}://${req.get("host")}` ||
            url.username ||
            url.password
          )
            return res.status(403).json({ ok: false });
        } catch {
          return res.status(403).json({ ok: false });
        }
      }
      if (Number(req.get("content-length")) > 4096)
        return res.status(413).json({ ok: false });
      return next();
    },
    express.json({ limit: "4kb", inflate: false }),
    (error, req, res, next) => {
      if (!error) return next();
      return res
        .status(error.status === 413 ? 413 : error.status === 415 ? 415 : 400)
        .json({
          ok: false,
          error:
            error.status === 413
              ? "Request too large"
              : error.status === 415
                ? "Unsupported encoding"
                : "Invalid JSON",
        });
    },
  );

  // Alert sends are serialised: bursts (e.g. a prospect clicking through
  // several pages, or a batch test) otherwise hit Resend's per-second limit
  // and fail silently — sendViaResend returns a truthy error object, so the
  // sendmail fallback never runs on a failed API call either.
  const alertQueue = [];
  let alertDraining = false;
  function enqueueAlert(send, key = "") {
    const now = Date.now();
    if (now - quotaStart >= 3600000) {
      quotaStart = now;
      notificationCount = 0;
    }
    for (const [id, time] of notifications)
      if (now - time >= 3600000) notifications.delete(id);
    if (notificationCount >= 30 || (key && notifications.has(key))) return;
    notificationCount++;
    if (key) notifications.set(key, now);
    alertQueue.push(send);
    if (alertDraining) return;
    alertDraining = true;
    (async () => {
      while (alertQueue.length) {
        try {
          await alertQueue.shift()();
        } catch {
          // alert delivery is best-effort; never stall the queue
        }
        if (process.env.NODE_ENV !== "test")
          await new Promise((r) => setTimeout(r, 600));
      }
      alertDraining = false;
    })();
  }

  // Platform visit beacon: every GET /<slug>/ or /<slug>/<page>.html on a
  // tracked coach logs an event with the path — that gives the pages-clicked
  // count per visit. The front door pings once per IP+slug per hour (each
  // distinct visit, not just the first ever); a returning visitor (seen >24h
  // ago) pings as 'revisit' so you can tell fresh opens from coming back.
  // The middleware only observes — the request falls through to the site.
  router.use((req, res, next) => {
    if (req.method !== "GET") return next();
    const match = req.path.match(
      /^\/([a-z0-9-]+)\/?((?:index|[a-z0-9-]+)\.html)?$/,
    );
    if (!match || !VALID_SLUGS.has(match[1])) return next();
    const slug = match[1];
    const page = match[2] || null; // null = front door
    const ua = cleanStr(req.headers["user-agent"], 200);
    const ip = realIp(req);
    if (BOT_UA.test(ua)) return next();
    const self = isSelfVisitor(ip, ua);

    const dedupeKey = `${slug}:${ip}`;
    const now = Date.now();
    const isVisit = !page || page === "index.html";
    const firstOfVisit = now - (recentSiteVisits.get(dedupeKey) || 0) > 3600000;
    recentSiteVisits.set(dedupeKey, now);
    if (recentSiteVisits.size > 5000) recentSiteVisits.clear();

    (async () => {
      let revisit = false;
      if (await ensureTable()) {
        if (isVisit && firstOfVisit) {
          const prior = await dbQuery(
            "SELECT 1 FROM pitch_events WHERE slug=$1 AND ip=$2 AND event IN ('site_visit','page_view') AND created_at < now() - interval '1 day' LIMIT 1",
            [slug, ip],
          ).catch(() => null);
          revisit = !!(prior && prior.rows && prior.rows.length);
        }
        logEvent({
          slug,
          event:
            isVisit && revisit
              ? "revisit"
              : isVisit
                ? "site_visit"
                : "page_view",
          sessionId: `site:${ip || ua.slice(0, 40)}`,
          ua: ua || null,
          ip: ip || null,
          path: page,
        });
      }
      if (isVisit && firstOfVisit) {
        const evt = revisit ? "revisit" : "site_visit";
        enqueueAlert(
          () =>
            (cleanStr(process.env.PITCH_NTFY_TOPIC) &&
              notifyViaNtfy({ slug, event: evt, pct: null, self })) ||
            (cleanStr(process.env.PITCH_WEB3FORMS_KEY) &&
              notifyViaWeb3Forms({ slug, event: evt, pct: null, self })) ||
            notify({ slug, event: evt, pct: null, self }),
        );
      }
    })().catch(() => {});
    next();
  });

  router.post("/api/pitch-event", async (req, res) => {
    const slug = cleanStr(req.body?.slug, 40);
    const event = cleanStr(req.body?.event, 20);
    const pctRaw = Number(req.body?.pct);
    const pct = Number.isFinite(pctRaw)
      ? Math.max(0, Math.min(100, Math.round(pctRaw)))
      : null;
    const sessionId = cleanStr(req.body?.sid, 64);
    const secsRaw = Number(req.body?.secs);
    const secs = Number.isFinite(secsRaw)
      ? Math.max(0, Math.min(36000, Math.round(secsRaw)))
      : null;

    if (Buffer.byteLength(JSON.stringify(req.body || {})) > 4096)
      return res.status(413).json({ ok: false });
    if (
      typeof req.body?.sid !== "string" ||
      !/^[a-zA-Z0-9_-]{8,64}$/.test(req.body.sid)
    )
      return res.status(400).json({ ok: false });
    const portfolioPage = PORTFOLIO_PAGES.get(slug);
    if (portfolioPage) {
      const target = req.body?.target;
      if (
        (event !== "view" && event !== "link_click") ||
        (event === "view" && target !== undefined) ||
        (event === "link_click" && !PORTFOLIO_TARGETS.has(target))
      )
        return res.status(400).json({ ok: false });

      const ua = cleanStr(req.headers["user-agent"], 200);
      const ip = realIp(req);
      if (
        isSelfVisitor(ip, ua) ||
        BOT_UA.test(ua) ||
        /prefetch/i.test(ua)
      ) {
        return res.json({ ok: true, ignored: true });
      }
      if (await ensureTable()) {
        await logEvent({
          slug,
          event,
          sessionId,
          path: target || portfolioPage.path,
        });
      }
      const label =
        event === "view"
          ? `opened ${portfolioPage.label}`
          : `clicked ${PORTFOLIO_TARGETS.get(target)}`;
      enqueueAlert(async () => {
        const result = await sendAlertEmail({
          to: cleanStr(
            process.env.PITCH_NOTIFY_TO || "chriswworldwide@outlook.com",
          ),
          subject: `Portfolio: ${label}`,
          body: [
            `Event: ${label}`,
            `Page: https://www.station9studio.co.uk${portfolioPage.path}`,
            target ? `Destination: ${target}` : null,
            `Anonymous session: ${sessionId}`,
            `Time: ${new Date().toISOString()}`,
            "Visitor identity and employer are not verified.",
          ]
            .filter(Boolean)
            .join("\n"),
        });
        if (!result?.ok) console.warn("[portfolio-alert] send failed:", result);
      }, `${slug}:${ip}:${event}:${target || ""}`);
      return res.json({ ok: true });
    }
    if (!VALID_SLUGS.has(slug) || !VALID_EVENTS.has(event)) {
      return res.status(400).json({ ok: false });
    }

    const ua = cleanStr(req.headers["user-agent"], 200);
    const ip = realIp(req);
    const self = isSelfVisitor(ip, ua);

    if (BOT_UA.test(ua)) return res.json({ ok: true });

    const ok = await ensureTable();
    if (ok) {
      logEvent({
        slug,
        event,
        pct,
        sessionId: sessionId || null,
        ua: ua || null,
        ip: ip || null,
        secs,
      });
    }

    if (
      EMAIL_EVENTS.has(event) &&
      (event !== "progress" || (pct !== null && pct >= 50))
    ) {
      // Fire-and-forget via the queue: Web3Forms when configured (zero-setup
      // delivery to any inbox), otherwise the Resend/sendmail path. Never
      // block the page.
      enqueueAlert(
        () =>
          (cleanStr(process.env.PITCH_NTFY_TOPIC) &&
            notifyViaNtfy({ slug, event, pct, self })) ||
          (cleanStr(process.env.PITCH_WEB3FORMS_KEY) &&
            notifyViaWeb3Forms({ slug, event, pct, self })) ||
          notify({ slug, event, pct, self }),
        `${slug}:${sessionId}:${event}:${event === "progress" ? pct : ""}`,
      );
    }

    return res.json({ ok: true });
  });

  // Pretty URLs: /pitch/<slug>/ → the per-prospect page. Static middleware
  // doesn't resolve directory indexes, so the route does it.
  router.get(/^\/pitch\/([a-z0-9-]+)\/?$/, (req, res) => {
    const slug = cleanStr(req.params[0], 40);
    if (!VALID_SLUGS.has(slug)) return res.status(404).send("not found");
    res.sendFile(path.join(pitchRoot, slug, "index.html"));
  });

  router.get("/pitch-views", async (req, res) => {
    res
      .set("Cache-Control", "no-store, private")
      .set("Referrer-Policy", "no-referrer");
    const supplied = Buffer.from(
      String(req.get("x-admin-key") || req.get("x-admin-api-key") || "").trim(),
    );
    const expected = Buffer.from(String(adminApiKey || ""));
    if (
      req.query.key !== undefined ||
      !expected.length ||
      supplied.length !== expected.length ||
      !timingSafeEqual(supplied, expected)
    ) {
      return res.status(404).send("not found");
    }
    if (!(await ensureTable())) {
      return res.status(503).json({ ok: false, error: "no db" });
    }
    const rows = await dbQuery(
      `SELECT slug, event, count(*) AS n, max(created_at) AS last_at,
              count(DISTINCT session_id) AS sessions
       FROM pitch_events
       GROUP BY slug, event
       ORDER BY slug, event`,
    );
    let latest = await dbQuery(
      `SELECT slug, event, pct, secs, session_id, ua, ip, path, created_at
       FROM pitch_events ORDER BY created_at DESC LIMIT 40`,
    ).catch(() => null);
    if (!latest || latest instanceof Error) {
      latest = await dbQuery(
        `SELECT slug, event, pct, session_id, ua, ip, created_at
         FROM pitch_events ORDER BY created_at DESC LIMIT 40`,
      ).catch(() => null);
    }
    // ?slug=<slug> — the full forensic trail for one prospect: every event,
    // page path, watch position and timestamp, newest first. The emails are
    // a sampled alert; this is the ledger behind them.
    const slugFilter = cleanStr(req.query.slug, 40);
    let trail = null;
    if (slugFilter) {
      trail = await dbQuery(
        `SELECT slug, event, pct, secs, session_id, ua, ip, path, created_at
         FROM pitch_events WHERE slug=$1 ORDER BY created_at DESC LIMIT 500`,
        [slugFilter],
      ).catch(() => null);
      if (!trail || trail instanceof Error) {
        trail = await dbQuery(
          `SELECT slug, event, pct, session_id, ua, ip, created_at
           FROM pitch_events WHERE slug=$1 ORDER BY created_at DESC LIMIT 500`,
          [slugFilter],
        ).catch(() => null);
      }
    }
    return res.json({
      ok: true,
      summary: rows?.rows || [],
      latest: latest?.rows || [],
      trail: trail?.rows || null,
    });
  });

  return router;
}
