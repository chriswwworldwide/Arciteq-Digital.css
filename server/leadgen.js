// server/leadgen.js
// Reusable Express router for all vertical: "leadgen" regional hubs.
// Serves full SSR pages on dedicated leadgen hostnames (at /) AND under
// /<tenant_id>/ for local/shared preview without touching PawVigil, Station 9,
// or coaching tenants. Also handles public B2B enquiry submission and
// Desk-protected lead/partner APIs.

import crypto from "node:crypto";
import express from "express";
import { ROOT_DIR, loadTenantsData } from "./data-files.js";
import {
  resolveTenantFromRequest,
  resolveTenantForPublicWrite,
  trustedBaseUrlForTenant,
} from "./tenancy.js";
import { sendAlertEmail } from "./email.js";
import {
  getLeadgenSlug,
  loadLeadgenSite,
  isEnquiryInLiveRegion,
  isGuideLive,
  getLiveGuides,
  getScheduledGuides,
  buildLeadgenSitemapPaths,
} from "../src/leadgen-config.js";
import {
  validateLeadgenEnquiry,
  formatOwnerAlertEmail,
  formatOwnerWhatsappAlert,
  formatPartnerForwardEmail,
  formatBuyerConfirmationEmail,
  getIsoWeekKey,
  formatWeeklyLeadgenDigest,
} from "../src/leadgen-scoring.js";
import {
  renderLeadgenHome,
  renderLeadgenCalculatorPage,
  renderLeadgenAreasIndex,
  renderLeadgenRegionPage,
  renderLeadgenLocationPage,
  renderLeadgenGuidesIndex,
  renderLeadgenGuidePage,
  renderLeadgenLegalPage,
  renderLeadgenDeskPage,
  renderLeadgenLlmsTxt,
} from "../src/leadgen-render.js";
import {
  findRecentLeadgenEnquiry,
  insertLeadgenEnquiry,
  listLeadgenEnquiries,
  getLeadgenEnquiry,
  updateLeadgenEnquiry,
  reserveLeadgenForwardSlot,
  releaseLeadgenForwardSlot,
  listLeadgenPartners,
  getLeadgenPartner,
  upsertLeadgenPartner,
  claimLeadgenEvent,
  releaseLeadgenEvent,
  getLeadgenHubDigestStats,
} from "./leadgen-db.js";
import { isValidEmail, normalizeEmail } from "../src/data-stitch.js";

function requestOrigin(req, tenant) {
  const host = String(req.get("host") || "").trim();
  const hostname = host.split(":")[0].toLowerCase();
  const isLocal =
    !hostname ||
    hostname === "localhost" ||
    hostname === "127.0.0.1" ||
    hostname === "[::1]" ||
    hostname.endsWith(".localhost");
  if (!isLocal && tenant?.canonicalHost) {
    return `https://${String(tenant.canonicalHost).toLowerCase()}`;
  }
  const proto =
    req.secure || req.get("x-forwarded-proto") === "https"
      ? "https"
      : req.protocol || "http";
  return host
    ? `${proto}://${host}`
    : trustedBaseUrlForTenant(tenant?.tenant_id);
}

function serveLeadgenRoute(
  req,
  res,
  next,
  { tenant, pack, subPath, basePath, now = new Date() },
) {
  const origin = requestOrigin(req, tenant);
  const clean = String(subPath || "/").replace(/\/+$/, "") || "/";
  const needsSlash = clean !== "/" && !String(subPath || "").endsWith("/");
  const rawUrl = String(req.originalUrl || req.url || "");
  const qIndex = rawUrl.indexOf("?");
  const querySuffix = qIndex >= 0 ? rawUrl.slice(qIndex) : "";
  const redirectWithSlash = (target) =>
    res.redirect(301, `${target}${querySuffix}`);

  const indexNowKey = String(pack.site?.indexNowKey || "").trim();
  if (
    indexNowKey &&
    /^[a-zA-Z0-9-]{8,128}$/.test(indexNowKey) &&
    clean === `/${indexNowKey}.txt`
  ) {
    return res.type("text/plain; charset=utf-8").send(indexNowKey);
  }

  if (clean === "/llms.txt") {
    return res
      .type("text/plain; charset=utf-8")
      .send(renderLeadgenLlmsTxt({ pack, basePath, origin, now }));
  }

  const sendHtml = (html, { noindex = false } = {}) => {
    if (noindex) {
      res.setHeader("X-Robots-Tag", "noindex, nofollow");
      res.setHeader("Cache-Control", "no-store, private");
    }
    return res.type("html").send(html);
  };

  if (clean === "/") {
    return sendHtml(renderLeadgenHome({ pack, basePath, origin, now }));
  }
  if (clean === "/calculator") {
    if (needsSlash) return redirectWithSlash(`${basePath}/calculator/`);
    return sendHtml(renderLeadgenCalculatorPage({ pack, basePath, origin }));
  }
  if (clean === "/areas") {
    if (needsSlash) return redirectWithSlash(`${basePath}/areas/`);
    return sendHtml(renderLeadgenAreasIndex({ pack, basePath, origin }));
  }
  if (clean.startsWith("/areas/")) {
    const slug = clean.slice("/areas/".length).toLowerCase();
    if (!slug || slug.includes("/")) return next();
    const location = pack.locationMap.get(slug);
    if (!location)
      return res.status(404).type("text/plain").send("Area not found");
    if (needsSlash)
      return redirectWithSlash(`${basePath}/areas/${location.slug}/`);
    return sendHtml(
      renderLeadgenLocationPage({ pack, location, basePath, origin }),
    );
  }
  if (clean === "/guides") {
    if (needsSlash) return redirectWithSlash(`${basePath}/guides/`);
    return sendHtml(renderLeadgenGuidesIndex({ pack, basePath, origin, now }));
  }
  if (clean.startsWith("/guides/")) {
    const slug = clean.slice("/guides/".length).toLowerCase();
    if (!slug || slug.includes("/")) return next();
    const guide = pack.guideMap.get(slug);
    if (!guide || !isGuideLive(guide, now))
      return res.status(404).type("text/plain").send("Guide not found");
    if (needsSlash)
      return redirectWithSlash(`${basePath}/guides/${guide.slug}/`);
    return sendHtml(
      renderLeadgenGuidePage({ pack, guide, basePath, origin, now }),
    );
  }
  if (clean === "/privacy") {
    if (needsSlash) return redirectWithSlash(`${basePath}/privacy/`);
    return sendHtml(
      renderLeadgenLegalPage({ pack, kind: "privacy", basePath, origin }),
    );
  }
  if (clean === "/terms") {
    if (needsSlash) return redirectWithSlash(`${basePath}/terms/`);
    return sendHtml(
      renderLeadgenLegalPage({ pack, kind: "terms", basePath, origin }),
    );
  }
  if (clean === "/desk") {
    if (needsSlash) return redirectWithSlash(`${basePath}/desk/`);
    return sendHtml(renderLeadgenDeskPage({ pack, basePath, origin, now }), {
      noindex: true,
    });
  }
  const regionSlug = clean.slice(1).toLowerCase();
  if (regionSlug && !regionSlug.includes("/")) {
    const region = pack.regionMap?.get(regionSlug);
    if (region && region.status === "live") {
      if (needsSlash) return redirectWithSlash(`${basePath}/${region.slug}/`);
      return sendHtml(
        renderLeadgenRegionPage({ pack, region, basePath, origin }),
      );
    }
  }
  return next();
}

export const MAX_FORWARD_PARTNERS = 3;

export function getForwardedPartners(enquiry) {
  if (
    Array.isArray(enquiry?.forwarded_partners) &&
    enquiry.forwarded_partners.length > 0
  ) {
    return enquiry.forwarded_partners;
  }
  if (enquiry?.partner_id) {
    return [
      {
        partner_id: enquiry.partner_id,
        company_name: enquiry.partner_company || "",
        email: enquiry.partner_email || "",
        forwarded_at: enquiry.forwarded_at || null,
      },
    ];
  }
  return [];
}

export function validateLeadgenForward({ enquiry, partner, pack = null }) {
  if (!enquiry) return { status: 404, error: "Enquiry not found" };
  if (!partner) return { status: 404, error: "Partner not found" };
  if (partner.active === false) {
    return {
      status: 400,
      error: "Partner is inactive and cannot receive leads.",
    };
  }

  const enquiryLoc = String(enquiry.location_slug || "")
    .trim()
    .toLowerCase();
  const isBroadRegion =
    enquiryLoc === "uk" ||
    (pack?.regionMap
      ? pack.regionMap.has(enquiryLoc)
      : enquiryLoc === "south-east");
  const partnerLocs = Array.isArray(partner.locations)
    ? partner.locations
        .map((s) =>
          String(s || "")
            .trim()
            .toLowerCase(),
        )
        .filter(Boolean)
    : [];
  if (
    partnerLocs.length > 0 &&
    enquiryLoc &&
    !isBroadRegion &&
    !partnerLocs.includes(enquiryLoc)
  ) {
    return {
      status: 400,
      error: `Partner does not cover ${enquiryLoc} (covers: ${partnerLocs.join(", ")}).`,
    };
  }

  const forwarded = getForwardedPartners(enquiry);
  if (
    forwarded.some((f) => String(f?.partner_id || "") === String(partner.id))
  ) {
    return {
      status: 409,
      error: "This enquiry has already been forwarded to that partner.",
    };
  }
  if (forwarded.length >= MAX_FORWARD_PARTNERS) {
    return {
      status: 409,
      error: `Consent limit reached: this enquiry has already been shared with ${MAX_FORWARD_PARTNERS} contractors.`,
    };
  }

  return { ok: true, forwarded };
}

function formatShortRef(id) {
  const clean = String(id || "")
    .replace(/[^a-zA-Z0-9]/g, "")
    .slice(0, 8)
    .toUpperCase();
  return clean ? `REF-${clean}` : "REF-LOGGED";
}

function canonicalOriginForTenant(tenant) {
  const canonicalHost = String(tenant?.canonicalHost || "")
    .trim()
    .toLowerCase();
  return canonicalHost
    ? `https://${canonicalHost}`
    : trustedBaseUrlForTenant(tenant?.tenant_id);
}

export async function processLeadgenScheduledGuideEvents({
  tenant,
  pack,
  now = new Date(),
  alertEmailTo = "",
  sendEmail = sendAlertEmail,
  fetchImpl = globalThis.fetch,
  claimEvent = claimLeadgenEvent,
  releaseEvent = releaseLeadgenEvent,
} = {}) {
  if (
    !tenant ||
    !pack ||
    pack.site?.previewOnly ||
    !Array.isArray(pack.guides)
  ) {
    return { indexNowPinged: [], queueEmptyAlertSent: false };
  }
  const tenantId = String(
    tenant.tenant_id || pack.site?.tenantId || pack.slug || "",
  ).trim();
  const origin = canonicalOriginForTenant(tenant);
  const host = new URL(origin).host;
  const scheduledWithDate = pack.guides.filter(
    (g) => g && typeof g === "object" && String(g.publishAt || "").trim(),
  );

  // 1) Auto-ping Bing IndexNow once per newly live scheduled guide
  const indexNowPinged = [];
  const indexNowKey = String(pack.site?.indexNowKey || "").trim();
  const autoIndexNowEnabled =
    Boolean(indexNowKey && /^[a-zA-Z0-9-]{8,128}$/.test(indexNowKey)) &&
    pack.site?.autoIndexNow !== false &&
    typeof fetchImpl === "function";

  if (autoIndexNowEnabled) {
    const claimedItems = [];
    for (const guide of scheduledWithDate) {
      if (!isGuideLive(guide, now)) continue;
      const eventKey = `indexnow:guide:${guide.slug}:${String(guide.publishAt).trim()}`;
      const claimed = await claimEvent(tenantId, eventKey);
      if (claimed) {
        claimedItems.push({
          eventKey,
          url: `${origin}/guides/${guide.slug}/`,
        });
      }
    }
    if (claimedItems.length > 0) {
      const newlyLiveUrls = claimedItems.map((i) => i.url);
      const urlList = [`${origin}/`, `${origin}/guides/`, ...newlyLiveUrls];
      let ok = false;
      try {
        const res = await fetchImpl("https://api.indexnow.org/indexnow", {
          method: "POST",
          headers: { "Content-Type": "application/json; charset=utf-8" },
          body: JSON.stringify({
            host,
            key: indexNowKey,
            keyLocation: `${origin}/${indexNowKey}.txt`,
            urlList,
          }),
        });
        ok = Boolean(res?.ok);
      } catch (err) {
        console.error("Leadgen auto IndexNow ping failed", err);
      }
      if (ok) {
        indexNowPinged.push(...newlyLiveUrls);
      } else {
        for (const item of claimedItems) {
          await releaseEvent(tenantId, item.eventKey);
        }
      }
    }
  }

  // 2) One-time owner email alert when the last scheduled guide unlocks
  let queueEmptyAlertSent = false;
  const remainingScheduled = getScheduledGuides(pack.guides, now);
  const recipient = String(
    alertEmailTo ||
      process.env.LEADGEN_ALERT_EMAIL ||
      process.env.RESEND_TO ||
      "",
  ).trim();
  if (
    scheduledWithDate.length > 0 &&
    remainingScheduled.length === 0 &&
    recipient &&
    typeof sendEmail === "function"
  ) {
    const lastPublishAt = scheduledWithDate
      .map((g) => String(g.publishAt || "").trim())
      .sort()
      .pop();
    const emptyEventKey = `queue_empty:${lastPublishAt}`;
    const claimed = await claimEvent(tenantId, emptyEventKey);
    if (claimed) {
      const brand = pack.site?.brandName || tenantId;
      let mailOk = false;
      try {
        const mailRes = await sendEmail({
          to: recipient,
          subject: `[${brand}] Guide queue empty — ready for next 4–6 guides or Wave 2 check`,
          body: [
            `All scheduled guides for ${brand} are now live (last scheduled publishAt: ${lastPublishAt}).`,
            "",
            "Guide queue empty — ready to queue next 4–6 guides or check Wave 2 gates.",
            "",
            `Lead Desk: ${origin}/desk/`,
          ].join("\n"),
        });
        mailOk = mailRes?.sent !== false && mailRes?.ok !== false;
      } catch (err) {
        console.error("Leadgen empty-queue owner alert failed", err);
      }
      if (mailOk) {
        queueEmptyAlertSent = true;
      } else {
        await releaseEvent(tenantId, emptyEventKey);
      }
    }
  }

  return { indexNowPinged, queueEmptyAlertSent };
}

function timingSafeSecretMatch(provided, expected) {
  const a = Buffer.from(String(provided || ""), "utf8");
  const b = Buffer.from(String(expected || ""), "utf8");
  if (!a.length || !b.length || a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

function isValidCronOrAdminRequest(req) {
  const authHeader = String(req.get("authorization") || "").trim();
  const bearer = authHeader.toLowerCase().startsWith("bearer ")
    ? authHeader.slice(7).trim()
    : "";
  const candidates = [
    String(req.get("x-cron-secret") || "").trim(),
    String(req.get("x-admin-key") || "").trim(),
    bearer,
  ].filter(Boolean);
  if (!candidates.length) return false;
  const secrets = [
    String(process.env.CRON_SECRET || "").trim(),
    String(process.env.ADMIN_API_KEY || "").trim(),
  ].filter(Boolean);
  if (!secrets.length) return false;
  return candidates.some((c) =>
    secrets.some((s) => timingSafeSecretMatch(c, s)),
  );
}

export async function runWeeklyLeadgenDigest({
  now = new Date(),
  force = false,
  alertEmailTo = "",
  sendEmail = sendAlertEmail,
  claimEvent = claimLeadgenEvent,
  releaseEvent = releaseLeadgenEvent,
  loadPack = (slug) => loadLeadgenSite(ROOT_DIR, slug),
  loadHubStats = getLeadgenHubDigestStats,
  tenants = null,
} = {}) {
  const weekKey = getIsoWeekKey(now);
  const eventKey = `weekly-digest:${weekKey}`;
  const allTenants = Array.isArray(tenants)
    ? tenants
    : loadTenantsData().list || [];
  const leadgenTenants = allTenants.filter(
    (t) => t && t.vertical === "leadgen",
  );

  const hubs = [];
  let fallbackRecipient = "";
  for (const tenant of leadgenTenants) {
    const tenantId = String(tenant.tenant_id || "").trim();
    const slug = getLeadgenSlug(tenant);
    const pack = loadPack(slug);
    if (!pack || pack.site?.previewOnly) continue;
    if (!fallbackRecipient) {
      fallbackRecipient = String(
        tenant?.leadgen?.alertEmail || pack.site?.alertEmail || "",
      ).trim();
    }
    const stats = (await loadHubStats(tenantId, now, { pack })) || {};
    const liveGuides = getLiveGuides(pack.guides || [], now);
    const scheduledGuides = getScheduledGuides(pack.guides || [], now);
    const nextPublishAt =
      scheduledGuides
        .map((g) => String(g.publishAt || "").trim())
        .filter(Boolean)
        .sort()[0] || null;
    const origin = canonicalOriginForTenant(tenant);
    hubs.push({
      tenantId,
      brandName: pack.site?.brandName || tenant?.seo?.brandName || tenantId,
      domain: tenant.canonicalHost || pack.site?.domain || "",
      enquiriesThisWeek: Number(stats.enquiriesThisWeek) || 0,
      enquiriesTotal: Number(stats.enquiriesTotal) || 0,
      organicThisWeek: Number(stats.organicThisWeek) || 0,
      paidThisWeek: Number(stats.paidThisWeek) || 0,
      billedThisWeekGbp: Number(stats.billedThisWeekGbp) || 0,
      unforwardedOver24h: Number(stats.unforwardedOver24h) || 0,
      areasMissingPartners: Array.isArray(stats.areasMissingPartners)
        ? stats.areasMissingPartners
        : [],
      liveGuidesCount: liveGuides.length,
      scheduledGuidesCount: scheduledGuides.length,
      nextPublishAt,
      deskUrl: `${origin}/desk/`,
    });
  }

  const recipient = String(
    alertEmailTo ||
      fallbackRecipient ||
      process.env.LEADGEN_ALERT_EMAIL ||
      process.env.RESEND_TO ||
      "",
  ).trim();
  const digest = formatWeeklyLeadgenDigest({
    hubs,
    weekKey,
    generatedAt: (now instanceof Date ? now : new Date())
      .toISOString()
      .slice(0, 10),
  });

  if (!recipient || typeof sendEmail !== "function") {
    return {
      ok: true,
      sent: false,
      skipped: true,
      reason: "alertEmail not configured",
      weekKey,
      hubCount: hubs.length,
      needsActionCount: digest.needsActionCount,
      subject: digest.subject,
    };
  }

  if (!force) {
    const claimed = await claimEvent("portfolio", eventKey);
    if (!claimed) {
      return {
        ok: true,
        sent: false,
        skipped: true,
        reason: `Already sent for ${weekKey}`,
        weekKey,
        hubCount: hubs.length,
        needsActionCount: digest.needsActionCount,
        subject: digest.subject,
      };
    }
  }

  let mailOk = false;
  let mailError = "";
  try {
    const mailRes = await sendEmail({
      to: recipient,
      subject: digest.subject,
      body: digest.body,
    });
    mailOk = mailRes?.sent !== false && mailRes?.ok !== false;
    if (!mailOk && mailRes?.error) mailError = String(mailRes.error);
  } catch (err) {
    mailError = err instanceof Error ? err.message : "Email send failed";
    console.error("Leadgen weekly digest email failed", err);
  }

  if (!mailOk) {
    if (!force) {
      await releaseEvent("portfolio", eventKey);
    }
    return {
      ok: false,
      sent: false,
      skipped: false,
      error: mailError || "Weekly digest email failed",
      weekKey,
      hubCount: hubs.length,
      needsActionCount: digest.needsActionCount,
      subject: digest.subject,
    };
  }

  return {
    ok: true,
    sent: true,
    skipped: false,
    weekKey,
    hubCount: hubs.length,
    needsActionCount: digest.needsActionCount,
    subject: digest.subject,
  };
}

export async function sendCallMeBotWhatsApp({
  phone,
  apikey,
  text,
  fetchImpl = globalThis.fetch,
  timeoutMs = 5000,
} = {}) {
  const cleanPhone = String(phone || "").replace(/[^\d+]/g, "");
  const cleanKey = String(apikey || "").trim();
  const cleanText = String(text || "").trim();
  if (
    !cleanPhone ||
    !cleanKey ||
    !cleanText ||
    typeof fetchImpl !== "function"
  ) {
    return { sent: false, skipped: true };
  }
  const params = new URLSearchParams({
    phone: cleanPhone,
    text: cleanText,
    apikey: cleanKey,
  });
  const url = `https://api.callmebot.com/whatsapp.php?${params.toString()}`;
  const res = await fetchImpl(url, {
    method: "GET",
    signal: AbortSignal.timeout(timeoutMs),
  });
  const body =
    typeof res.text === "function" ? await res.text().catch(() => "") : "";
  if (!res.ok) {
    return { sent: false, status: res.status, reason: "http_error" };
  }
  if (
    body &&
    /(invalid|not registered|error|cannot be sent|paused|rate limit|forbidden|denied)/i.test(
      body,
    )
  ) {
    return { sent: false, status: res.status, reason: "callmebot_rejected" };
  }
  return { sent: true, status: res.status };
}

export function createLeadgenRouter({
  requireDeskAccess,
  submissionLimiter,
  alertEmailTo = "",
  findRecentEnquiry = findRecentLeadgenEnquiry,
  insertEnquiry = insertLeadgenEnquiry,
  sendEmail = sendAlertEmail,
  sendWhatsApp = sendCallMeBotWhatsApp,
  getNow = () => new Date(),
  fetchImpl = globalThis.fetch,
  loadPack = (slug) => loadLeadgenSite(ROOT_DIR, slug),
  claimEvent = claimLeadgenEvent,
  releaseEvent = releaseLeadgenEvent,
  loadHubStats = getLeadgenHubDigestStats,
  enableWeeklyDigestScheduler = process.env.NODE_ENV !== "test",
} = {}) {
  const router = express.Router();

  // ---- Public B2B Lead Submission API ----
  router.post("/api/leadgen/enquiry", async (req, res) => {
    try {
      const tenant = resolveTenantForPublicWrite(req, req.body?.tenant_id);
      if (!tenant || tenant.vertical !== "leadgen") {
        return res.status(400).json({ error: "Unknown leadgen hub" });
      }
      const tenantId = String(tenant.tenant_id);
      if (
        submissionLimiter &&
        !submissionLimiter.check(`${tenantId}:${req.ip}`).ok
      ) {
        return res.status(429).json({
          error: "Too many requests — please try again in a few minutes.",
        });
      }

      const slug = getLeadgenSlug(tenant);
      const pack = loadLeadgenSite(ROOT_DIR, slug);
      if (!pack) {
        return res.status(500).json({ error: "Hub configuration missing" });
      }

      const locSlug = String(req.body?.locationSlug || "").toLowerCase();
      const matchedLocation = pack.locationMap.get(locSlug) || null;
      const matchedRegion =
        !matchedLocation && locSlug ? pack.regionMap?.get(locSlug) : null;
      const regionPricing =
        matchedRegion?.status === "live"
          ? matchedRegion.hourlyLow != null && matchedRegion.hourlyHigh != null
            ? {
                hourlyLow: matchedRegion.hourlyLow,
                hourlyHigh: matchedRegion.hourlyHigh,
              }
            : matchedRegion.projectLow != null &&
                matchedRegion.projectHigh != null
              ? {
                  projectLow: matchedRegion.projectLow,
                  projectHigh: matchedRegion.projectHigh,
                }
              : matchedRegion.low != null && matchedRegion.high != null
                ? { low: matchedRegion.low, high: matchedRegion.high }
                : null
          : null;
      const location =
        matchedLocation || (regionPricing ? { pricing: regionPricing } : null);

      const checked = validateLeadgenEnquiry(req.body, {
        site: pack.site,
        location,
      });
      if (checked.honeypot) {
        return res.json({ ok: true });
      }
      if (checked.error) {
        return res.status(400).json({ error: checked.error });
      }

      const inLiveRegion = isEnquiryInLiveRegion({
        pack,
        locationSlug: checked.enquiry.location_slug,
        postcode: checked.enquiry.postcode,
      });
      const estimateUnit = pack.site?.estimateUnit || "month";
      if (pack.site.previewOnly === true) {
        return res.json({
          ok: true,
          preview: true,
          ref: "PREVIEW",
          confirmationMessage: inLiveRegion
            ? "Your roof survey request passed the preview checks. No appointment was booked, and your details were not saved or sent."
            : `This postcode is outside the ${pack.site.regionName || "local"} survey area. This preview did not save or send your details.`,
          estimate: {
            low: checked.enquiry.estimate_low,
            high: checked.enquiry.estimate_high,
            unit: estimateUnit,
          },
        });
      }
      const outOfRegionMessage =
        pack.site?.outOfRegionNotice ||
        "Thank you — your enquiry is logged. Your postcode is outside our currently live regional hubs, so we have recorded your brief for upcoming Wave 2 regional coverage rather than promising immediate local quotes.";

      // 24-hour duplicate-submission guard (same tenant + lowercased email + normalised postcode).
      const existing = await findRecentEnquiry(tenantId, {
        email: checked.enquiry.email,
        postcode: checked.enquiry.postcode,
        windowHours: 24,
      });
      if (existing) {
        const existingRef = formatShortRef(existing.id);
        return res.status(200).json({
          ok: true,
          id: existing.id,
          ref: existingRef,
          duplicate: true,
          outOfRegion: !inLiveRegion,
          confirmationMessage: `We already have your enquiry logged under ${existingRef} within the last 24 hours — there's no need to resubmit.`,
          estimate: {
            low: checked.enquiry.estimate_low,
            high: checked.enquiry.estimate_high,
            unit: estimateUnit,
          },
        });
      }

      const saved = await insertEnquiry(tenantId, checked.enquiry);
      const refId = formatShortRef(saved.id);

      const base = trustedBaseUrlForTenant(tenantId);
      const deskUrl = `${base}/desk/`;

      // Instant owner alert email via existing Resend/sendmail stack (non-blocking).
      const notifyTo = String(
        tenant.leadgen?.alertEmail ||
          alertEmailTo ||
          process.env.ALERT_EMAIL_TO ||
          "",
      ).trim();
      if (notifyTo) {
        const emailPayload = formatOwnerAlertEmail({
          site: pack.site,
          enquiry: checked.enquiry,
          deskUrl,
        });
        Promise.resolve(
          sendEmail({
            to: notifyTo,
            subject: emailPayload.subject,
            body: emailPayload.body,
          }),
        ).catch((err) => {
          console.error("Leadgen owner alert email failed", err);
        });
      }

      // Optional instant owner WhatsApp ping via CallMeBot (non-blocking).
      const whatsappPhone = String(
        process.env.WHATSAPP_ALERT_PHONE || "",
      ).trim();
      const whatsappApikey = String(
        process.env.WHATSAPP_ALERT_APIKEY || "",
      ).trim();
      if (
        whatsappPhone &&
        whatsappApikey &&
        typeof sendWhatsApp === "function"
      ) {
        const text = formatOwnerWhatsappAlert({
          site: pack.site,
          enquiry: checked.enquiry,
          refId,
          deskUrl,
        });
        Promise.resolve(
          sendWhatsApp({
            phone: whatsappPhone,
            apikey: whatsappApikey,
            text,
            fetchImpl,
          }),
        )
          .then((waRes) => {
            if (waRes && waRes.sent === false && !waRes.skipped) {
              console.error(
                "Leadgen owner WhatsApp alert rejected",
                waRes.status || "",
                waRes.reason || "",
              );
            }
          })
          .catch((err) => {
            console.error(
              "Leadgen owner WhatsApp alert failed",
              err instanceof Error ? err.message : "unknown error",
            );
          });
      }

      // Instant buyer confirmation email (non-blocking — mail errors never fail submission).
      const buyerEmail = formatBuyerConfirmationEmail({
        site: pack.site,
        enquiry: { ...checked.enquiry, id: saved.id },
        refId,
        inLiveRegion,
      });
      Promise.resolve(
        sendEmail({
          to: checked.enquiry.email,
          subject: buyerEmail.subject,
          body: buyerEmail.body,
        }),
      ).catch((err) => {
        console.error("Leadgen buyer confirmation email failed", err);
      });

      return res.status(201).json({
        ok: true,
        id: saved.id,
        ref: refId,
        duplicate: false,
        outOfRegion: !inLiveRegion,
        confirmationMessage: inLiveRegion ? undefined : outOfRegionMessage,
        estimate: {
          low: checked.enquiry.estimate_low,
          high: checked.enquiry.estimate_high,
          unit: estimateUnit,
        },
      });
    } catch (err) {
      console.error("Leadgen enquiry failed", err);
      return res.status(500).json({ error: "Could not save your enquiry." });
    }
  });

  // ---- Protected Desk APIs ----
  router.get("/api/leadgen/desk/leads", async (req, res) => {
    try {
      const access = await requireDeskAccess(req, res);
      if (!access) return undefined;
      const tenantId = String(access.tenant?.tenant_id || "");
      const enquiries = await listLeadgenEnquiries(tenantId, {
        status: String(req.query?.status || "").trim(),
        locationSlug: String(req.query?.locationSlug || "").trim(),
      });
      return res.json({ ok: true, tenant_id: tenantId, enquiries });
    } catch (err) {
      console.error("Leadgen desk list failed", err);
      return res.status(500).json({ error: "Failed to load enquiries" });
    }
  });

  router.patch("/api/leadgen/desk/leads/:id", async (req, res) => {
    try {
      const access = await requireDeskAccess(req, res);
      if (!access) return undefined;
      const tenantId = String(access.tenant?.tenant_id || "");
      const leadId = String(req.params.id || "");
      let billedAmount = req.body?.billed_amount_gbp;

      // If marked "billed" from Desk without an explicit override amount, compute
      // billed_amount_gbp from forwarded per-lead partner(s)' price_gbp (excluding
      // monthly retainers) so weekly totals stay accurate even after additional forwards.
      if (req.body?.status === "billed" && billedAmount === undefined) {
        const existing = await getLeadgenEnquiry(tenantId, leadId);
        if (!existing)
          return res.status(404).json({ error: "Enquiry not found" });
        const forwarded = Array.isArray(existing.forwarded_partners)
          ? existing.forwarded_partners
          : [];
        const partnerIds = [
          ...new Set(
            [
              ...forwarded.map((f) => String(f?.partner_id || "").trim()),
              String(existing.partner_id || "").trim(),
            ].filter(Boolean),
          ),
        ];
        if (partnerIds.length > 0) {
          const partnerRows = await Promise.all(
            partnerIds.map((pid) => getLeadgenPartner(tenantId, pid)),
          );
          const sum = partnerRows.reduce((acc, p) => {
            if (!p || p.billing_model === "retainer") return acc;
            return acc + (Number(p.price_gbp) || 0);
          }, 0);
          if (sum > 0) billedAmount = sum;
        }
      }

      const updated = await updateLeadgenEnquiry(tenantId, leadId, {
        status: req.body?.status,
        partner_id: req.body?.partner_id,
        billed_amount_gbp: billedAmount,
      });
      if (!updated) return res.status(404).json({ error: "Enquiry not found" });
      return res.json({ ok: true, enquiry: updated });
    } catch (err) {
      console.error("Leadgen desk update failed", err);
      return res.status(500).json({ error: "Failed to update enquiry" });
    }
  });

  router.post("/api/leadgen/desk/leads/:id/forward", async (req, res) => {
    try {
      const access = await requireDeskAccess(req, res);
      if (!access) return undefined;
      const tenant = access.tenant;
      const tenantId = String(tenant?.tenant_id || "");
      const leadId = String(req.params.id || "");
      const partnerId = String(req.body?.partner_id || "").trim();
      if (!partnerId) {
        return res.status(400).json({ error: "partner_id is required" });
      }

      const [enquiry, partner] = await Promise.all([
        getLeadgenEnquiry(tenantId, leadId),
        getLeadgenPartner(tenantId, partnerId),
      ]);
      const forwardPack = loadLeadgenSite(ROOT_DIR, getLeadgenSlug(tenant));
      const check = validateLeadgenForward({
        enquiry,
        partner,
        pack: forwardPack,
      });
      if (!check.ok) {
        return res.status(check.status).json({ error: check.error });
      }

      const nowIso = new Date().toISOString();
      const reserved = await reserveLeadgenForwardSlot(
        tenantId,
        leadId,
        {
          partner_id: partner.id,
          company_name: partner.company_name,
          email: partner.email,
          forwarded_at: nowIso,
        },
        MAX_FORWARD_PARTNERS,
      );
      if (!reserved) {
        return res.status(409).json({
          error: `Consent limit reached or already forwarded to this partner (max ${MAX_FORWARD_PARTNERS}).`,
        });
      }

      const pack = loadLeadgenSite(ROOT_DIR, getLeadgenSlug(tenant));
      const msg = formatPartnerForwardEmail({
        site: pack?.site || { brandName: tenantId },
        enquiry,
        partner,
      });

      const sent = await sendAlertEmail({
        to: partner.email,
        subject: msg.subject,
        body: msg.body,
      });
      if (!sent?.ok) {
        await releaseLeadgenForwardSlot(
          tenantId,
          leadId,
          partner.id,
          enquiry.status,
        );
        return res.status(502).json({
          error:
            sent?.error ||
            "Email delivery failed; enquiry was not marked as forwarded.",
        });
      }

      return res.json({
        ok: true,
        emailed: true,
        enquiry: reserved,
      });
    } catch (err) {
      console.error("Leadgen desk forward failed", err);
      return res.status(500).json({ error: "Failed to forward enquiry" });
    }
  });

  router.get("/api/leadgen/desk/partners", async (req, res) => {
    try {
      const access = await requireDeskAccess(req, res);
      if (!access) return undefined;
      const tenantId = String(access.tenant?.tenant_id || "");
      const partners = await listLeadgenPartners(tenantId);
      return res.json({ ok: true, tenant_id: tenantId, partners });
    } catch (err) {
      console.error("Leadgen partners list failed", err);
      return res.status(500).json({ error: "Failed to load partners" });
    }
  });

  router.post("/api/leadgen/desk/partners", async (req, res) => {
    try {
      const access = await requireDeskAccess(req, res);
      if (!access) return undefined;
      const tenantId = String(access.tenant?.tenant_id || "");
      const companyName = String(req.body?.company_name || "").trim();
      const email = normalizeEmail(req.body?.email);
      if (!companyName || !email || !isValidEmail(email)) {
        return res
          .status(400)
          .json({ error: "company_name and valid email are required" });
      }
      const partner = await upsertLeadgenPartner(tenantId, {
        ...req.body,
        company_name: companyName,
        email,
      });
      return res.status(201).json({ ok: true, partner });
    } catch (err) {
      console.error("Leadgen partner save failed", err);
      return res.status(500).json({ error: "Failed to save partner" });
    }
  });

  router.post("/api/leadgen/desk/indexnow", async (req, res) => {
    try {
      const access = await requireDeskAccess(req, res);
      if (!access) return undefined;
      const tenant = access.tenant;
      const slug = getLeadgenSlug(tenant);
      const pack = loadPack(slug);
      if (!pack) {
        return res.status(404).json({ error: "Leadgen hub config missing" });
      }
      const key = String(pack.site?.indexNowKey || "").trim();
      if (!key || !/^[a-zA-Z0-9-]{8,128}$/.test(key)) {
        return res.status(200).json({
          ok: true,
          skipped: true,
          reason: "indexNowKey not configured",
          submittedCount: 0,
        });
      }
      if (typeof fetchImpl !== "function") {
        return res.status(500).json({ error: "Fetch client unavailable" });
      }
      const now = typeof getNow === "function" ? getNow() : new Date();
      const origin = canonicalOriginForTenant(tenant);
      const host = new URL(origin).host;
      const entries = buildLeadgenSitemapPaths(pack, now);
      const urlList = entries.map((e) => `${origin}${e.path}`);
      const upstream = await fetchImpl("https://api.indexnow.org/indexnow", {
        method: "POST",
        headers: { "Content-Type": "application/json; charset=utf-8" },
        body: JSON.stringify({
          host,
          key,
          keyLocation: `${origin}/${key}.txt`,
          urlList,
        }),
      });
      if (!upstream.ok) {
        return res.status(502).json({
          ok: false,
          status: upstream.status,
          error: `IndexNow returned HTTP ${upstream.status}`,
          submittedCount: urlList.length,
        });
      }
      return res.status(200).json({
        ok: true,
        skipped: false,
        status: upstream.status,
        host,
        submittedCount: urlList.length,
      });
    } catch (err) {
      console.error("Leadgen IndexNow ping failed", err);
      return res.status(502).json({ error: "IndexNow ping failed" });
    }
  });

  // ---- Weekly Portfolio Digest (Cron + Desk Test Trigger) ----
  router.post("/api/leadgen/cron/weekly-digest", async (req, res) => {
    try {
      if (!isValidCronOrAdminRequest(req)) {
        return res
          .status(401)
          .json({ error: "Unauthorized: valid cron or admin secret required" });
      }
      const now = typeof getNow === "function" ? getNow() : new Date();
      const force = Boolean(req.body?.force);
      const result = await runWeeklyLeadgenDigest({
        now,
        force,
        alertEmailTo,
        sendEmail,
        claimEvent,
        releaseEvent,
        loadPack,
        loadHubStats,
      });
      return res.status(result.ok ? 200 : 502).json(result);
    } catch (err) {
      console.error("Leadgen weekly digest cron failed", err);
      return res.status(500).json({ error: "Weekly digest failed" });
    }
  });

  router.post("/api/leadgen/desk/test-digest", async (req, res) => {
    try {
      const access = await requireDeskAccess(req, res);
      if (!access) return undefined;
      const now = typeof getNow === "function" ? getNow() : new Date();
      const scopedTenants =
        access.role === "admin" ? null : [access.tenant].filter(Boolean);
      const result = await runWeeklyLeadgenDigest({
        now,
        force: true,
        alertEmailTo,
        sendEmail,
        claimEvent,
        releaseEvent,
        loadPack,
        loadHubStats,
        tenants: scopedTenants,
      });
      return res.status(result.ok ? 200 : 502).json(result);
    } catch (err) {
      console.error("Leadgen test digest failed", err);
      return res.status(500).json({ error: "Test digest failed" });
    }
  });

  if (enableWeeklyDigestScheduler) {
    const checkWeeklyDigest = () => {
      const now = typeof getNow === "function" ? getNow() : new Date();
      // Monday 08:00+ UTC; Postgres leadgen_events weekly-digest:YYYY-Www guarantees at-most-once delivery per week
      if (now.getUTCDay() === 1 && now.getUTCHours() >= 8) {
        void runWeeklyLeadgenDigest({
          now,
          force: false,
          alertEmailTo,
          sendEmail,
          claimEvent,
          releaseEvent,
          loadPack,
          loadHubStats,
        }).catch((err) => {
          console.error("Scheduled leadgen weekly digest failed", err);
        });
      }
    };
    const timer = setInterval(checkWeeklyDigest, 30 * 60 * 1000);
    if (typeof timer.unref === "function") timer.unref();
  }

  // ---- SSR Page Routes (Dedicated Host + Path-Mounted Local Preview) ----
  router.use((req, res, next) => {
    if (req.method !== "GET" && req.method !== "HEAD") return next();
    const p = req.path || "/";
    if (
      p === "/sitemap.xml" ||
      p === "/robots.txt" ||
      p === "/health" ||
      p.startsWith("/api/") ||
      p.startsWith("/leadgen-chassis/")
    ) {
      return next();
    }

    const now = typeof getNow === "function" ? getNow() : new Date();

    // 1) Host-matched leadgen tenant (e.g. cleandeskuk.co.uk or cleandeskuk.localhost)
    const hostTenant = resolveTenantFromRequest(req);
    if (hostTenant?.vertical === "leadgen") {
      const slug = getLeadgenSlug(hostTenant);
      const pack = loadPack(slug);
      if (!pack) return next();
      void processLeadgenScheduledGuideEvents({
        tenant: hostTenant,
        pack,
        now,
        alertEmailTo,
        sendEmail,
        fetchImpl,
        claimEvent,
        releaseEvent,
      }).catch((err) => {
        console.error("Leadgen scheduled guide hook failed", err);
      });
      return serveLeadgenRoute(req, res, next, {
        tenant: hostTenant,
        pack,
        subPath: p,
        basePath: "",
        now,
      });
    }

    // 2) Path-mounted local/shared preview (e.g. localhost:3000/cleandeskuk/...)
    const seg = p.split("/")[1]?.toLowerCase() || "";
    if (!seg || !/^[a-z0-9-]+$/.test(seg)) return next();
    const tenants = loadTenantsData().list;
    const pathTenant = tenants.find(
      (t) => t?.vertical === "leadgen" && String(t.tenant_id || "") === seg,
    );
    if (!pathTenant) return next();
    const pack = loadLeadgenSite(ROOT_DIR, getLeadgenSlug(pathTenant));
    if (!pack) return next();

    if (p === `/${seg}`) {
      return res.redirect(301, `/${seg}/`);
    }
    const subPath = p.slice(`/${seg}`.length) || "/";
    return serveLeadgenRoute(req, res, next, {
      tenant: pathTenant,
      pack,
      subPath,
      basePath: `/${seg}`,
      now,
    });
  });

  return router;
}
