// src/leadgen-config.js
// Loads and validates a leadgen hub's JSON pack from leadgen-sites/<slug>/
// (site.json, locations.json, guides.json) and builds canonical URLs and
// sitemap entries. Shared across every vertical: "leadgen" hub.

import fs from "node:fs";
import path from "node:path";

const cache = new Map();

function readJson(filePath) {
  const raw = fs.readFileSync(filePath, "utf8");
  return JSON.parse(raw);
}

export function clearLeadgenCache() {
  cache.clear();
}

export function getLeadgenSlug(tenant) {
  if (!tenant || tenant.vertical !== "leadgen") return "";
  const slug = String(tenant.leadgen?.slug || tenant.tenant_id || "").trim();
  return /^[a-z0-9-]+$/.test(slug) ? slug : "";
}

export function loadLeadgenSite(rootDir, slug) {
  if (!slug || !/^[a-z0-9-]+$/.test(slug)) return null;
  const dir = path.join(rootDir, "leadgen-sites", slug);
  const sitePath = path.join(dir, "site.json");
  if (!fs.existsSync(sitePath)) return null;

  const statKey = [
    sitePath,
    path.join(dir, "locations.json"),
    path.join(dir, "guides.json"),
  ]
    .map((f) => (fs.existsSync(f) ? fs.statSync(f).mtimeMs : 0))
    .join(":");

  const cached = cache.get(dir);
  if (cached && cached.statKey === statKey) return cached.data;

  const site = readJson(sitePath);
  const locations = fs.existsSync(path.join(dir, "locations.json"))
    ? readJson(path.join(dir, "locations.json"))
    : [];
  const guides = fs.existsSync(path.join(dir, "guides.json"))
    ? readJson(path.join(dir, "guides.json"))
    : [];

  const locationList = Array.isArray(locations)
    ? locations
    : Array.isArray(locations?.locations)
      ? locations.locations
      : [];
  const guideList = Array.isArray(guides)
    ? guides
    : Array.isArray(guides?.guides)
      ? guides.guides
      : [];

  const regionList = Array.isArray(site?.regions) ? site.regions : [];
  const liveRegions = regionList.filter(
    (r) => r && typeof r.slug === "string" && r.status === "live",
  );
  const plannedRegions = regionList.filter(
    (r) => r && typeof r.slug === "string" && r.status !== "live",
  );
  const regionMap = new Map(
    regionList
      .filter((r) => r && typeof r.slug === "string")
      .map((r) => [r.slug.toLowerCase(), r]),
  );

  const locationMap = new Map(
    locationList
      .filter((loc) => loc && typeof loc.slug === "string")
      .map((loc) => [loc.slug.toLowerCase(), loc]),
  );
  const locationsByRegion = new Map();
  for (const loc of locationList) {
    const reg = String(loc?.region || "").toLowerCase() || "default";
    if (!locationsByRegion.has(reg)) locationsByRegion.set(reg, []);
    locationsByRegion.get(reg).push(loc);
  }

  const guideMap = new Map(
    guideList
      .filter((g) => g && typeof g.slug === "string")
      .map((g) => [g.slug.toLowerCase(), g]),
  );

  const data = {
    slug,
    site,
    regions: regionList,
    liveRegions,
    plannedRegions,
    regionMap,
    locations: locationList,
    locationMap,
    locationsByRegion,
    guides: guideList,
    guideMap,
  };
  cache.set(dir, { statKey, data });
  return data;
}

function resolveNowMs(now = new Date()) {
  if (now instanceof Date) {
    const ms = now.getTime();
    return Number.isFinite(ms) ? ms : Date.now();
  }
  if (typeof now === "number" && Number.isFinite(now)) return now;
  const parsed = Date.parse(String(now ?? ""));
  return Number.isFinite(parsed) ? parsed : Date.now();
}

function parsePublishAtMs(raw) {
  const s = String(raw || "").trim();
  if (!s) return NaN;
  const isoDatePrefix = /^(\d{4})-(\d{2})-(\d{2})(?:$|T)/.exec(s);
  if (isoDatePrefix) {
    const year = Number(isoDatePrefix[1]);
    const month = Number(isoDatePrefix[2]);
    const day = Number(isoDatePrefix[3]);
    const check = new Date(Date.UTC(year, month - 1, day));
    if (
      check.getUTCFullYear() !== year ||
      check.getUTCMonth() !== month - 1 ||
      check.getUTCDate() !== day
    ) {
      return NaN;
    }
  }
  const ms = Date.parse(s);
  return Number.isFinite(ms) ? ms : NaN;
}

export function isGuideLive(guide, now = new Date()) {
  if (!guide || typeof guide !== "object") return false;
  const raw = String(guide.publishAt || "").trim();
  if (!raw) return true;
  const publishMs = parsePublishAtMs(raw);
  if (!Number.isFinite(publishMs)) return false;
  return publishMs <= resolveNowMs(now);
}

export function getLiveGuides(guides, now = new Date()) {
  if (!Array.isArray(guides)) return [];
  const nowMs = resolveNowMs(now);
  return guides.filter((g) => isGuideLive(g, nowMs));
}

export function getScheduledGuides(guides, now = new Date()) {
  if (!Array.isArray(guides)) return [];
  const nowMs = resolveNowMs(now);
  return guides
    .filter((g) => {
      if (!g || typeof g !== "object") return false;
      const publishMs = parsePublishAtMs(g.publishAt);
      return Number.isFinite(publishMs) && publishMs > nowMs;
    })
    .sort(
      (a, b) => parsePublishAtMs(a.publishAt) - parsePublishAtMs(b.publishAt),
    );
}

export function buildLeadgenSitemapPaths(pack, now = new Date()) {
  if (!pack || pack.site?.previewOnly) return [];
  const updated = String(pack.site?.updatedAt || "").slice(0, 10);
  const liveGuides = getLiveGuides(pack.guides, now);
  const dateCandidates = [updated];
  for (const guide of liveGuides) {
    const d = String(guide?.updatedAt || guide?.publishAt || "").slice(0, 10);
    if (/^\d{4}-\d{2}-\d{2}$/.test(d)) dateCandidates.push(d);
  }
  const latestLiveDate =
    dateCandidates
      .filter((d) => /^\d{4}-\d{2}-\d{2}$/.test(d))
      .sort()
      .pop() || updated;

  const entries = [
    {
      path: "/",
      priority: "1.0",
      changefreq: "weekly",
      lastmod: latestLiveDate,
    },
    {
      path: "/calculator/",
      priority: "0.95",
      changefreq: "weekly",
      lastmod: updated,
    },
    {
      path: "/areas/",
      priority: "0.9",
      changefreq: "weekly",
      lastmod: updated,
    },
    {
      path: "/guides/",
      priority: "0.85",
      changefreq: "weekly",
      lastmod: latestLiveDate,
    },
  ];

  for (const region of pack.liveRegions || []) {
    entries.push({
      path: `/${region.slug}/`,
      priority: "0.9",
      changefreq: "weekly",
      lastmod: String(region.updatedAt || updated).slice(0, 10),
    });
  }

  for (const loc of pack.locations || []) {
    entries.push({
      path: `/areas/${loc.slug}/`,
      priority: "0.9",
      changefreq: "monthly",
      lastmod: String(loc.updatedAt || updated).slice(0, 10),
    });
  }

  for (const guide of liveGuides) {
    entries.push({
      path: `/guides/${guide.slug}/`,
      priority: "0.8",
      changefreq: "monthly",
      lastmod: String(guide.updatedAt || guide.publishAt || updated).slice(
        0,
        10,
      ),
    });
  }

  entries.push(
    {
      path: "/privacy/",
      priority: "0.3",
      changefreq: "yearly",
      lastmod: updated,
    },
    {
      path: "/terms/",
      priority: "0.3",
      changefreq: "yearly",
      lastmod: updated,
    },
  );

  return entries;
}

// Checks whether an enquiry's chosen locationSlug or postcode prefix falls
// inside a currently live region of the hub pack. Used to set honest
// confirmation messaging when Wave 2 demand arrives from outside live regions.
export function isEnquiryInLiveRegion({ pack, locationSlug, postcode }) {
  if (!pack) return true;
  const slug = String(locationSlug || "")
    .trim()
    .toLowerCase();

  // Build live postcode coverage across currently live regions.
  const liveRegionSlugs = new Set(
    (pack.liveRegions || []).map((r) => String(r.slug || "").toLowerCase()),
  );
  const liveDistricts = new Set();
  const liveRanges = [];
  for (const loc of pack.locations || []) {
    if (
      liveRegionSlugs.size > 0 &&
      loc.region &&
      !liveRegionSlugs.has(String(loc.region).toLowerCase())
    ) {
      continue;
    }
    const perArea = new Map();
    for (const pc of loc.postcodes || []) {
      const cleaned = String(pc || "")
        .trim()
        .toUpperCase();
      const rangeMatch = cleaned.match(/^([A-Z]{1,2})(\d+)[–-]\1(\d+)$/);
      if (rangeMatch) {
        const [, area, startStr, endStr] = rangeMatch;
        const min = Math.min(Number(startStr), Number(endStr));
        const max = Math.max(Number(startStr), Number(endStr));
        liveRanges.push({ area, min, max });
        continue;
      }
      const m = cleaned.match(/^([A-Z]{1,2})(\d+)([A-Z]?)$/);
      if (!m) continue;
      liveDistricts.add(m[0]);
      if (!m[3]) {
        const area = m[1];
        const num = Number(m[2]);
        const cur = perArea.get(area) || { min: num, max: num };
        cur.min = Math.min(cur.min, num);
        cur.max = Math.max(cur.max, num);
        perArea.set(area, cur);
      }
    }
    for (const [area, range] of perArea.entries()) {
      liveRanges.push({ area, min: range.min, max: range.max });
    }
  }

  // When a postcode is supplied and live postcode districts are configured,
  // check the postcode first so an uncovered postcode entered on a preselected
  // town page (e.g. LS1 4AP on /areas/reading/) still receives the Wave 2 notice.
  const cleaned = String(postcode || "")
    .trim()
    .toUpperCase()
    .replace(/[\s-]+/g, "");
  if (cleaned && liveDistricts.size > 0) {
    // Strip UK inward code (e.g. "3EU") if present, leaving the outward district (e.g. "RG1", "MK7", "MK40").
    const outward =
      cleaned.length > 4 && /\d[A-Z]{2}$/.test(cleaned)
        ? cleaned.slice(0, -3)
        : cleaned;
    if (liveDistricts.has(outward)) return true;

    const outMatch = outward.match(/^([A-Z]{1,2})(\d+)$/);
    if (!outMatch) return false;
    const outArea = outMatch[1];
    const outNum = Number(outMatch[2]);
    return liveRanges.some(
      (r) => r.area === outArea && outNum >= r.min && outNum <= r.max,
    );
  }

  if (slug && pack.locationMap?.has(slug)) return true;
  const reg = slug ? pack.regionMap?.get(slug) : null;
  if (reg && reg.status === "live") return true;

  return !liveDistricts.size;
}

// Anti-doorway check: verifies every location page carries genuinely distinct
// local data (local highlights/parks, pricing bands, postcodes, local FAQs)
// and belongs to a live region when regions are configured.
export function validateLocationUniqueness(locations, regions = []) {
  const errors = [];
  const seenSlugs = new Set();
  const seenIntros = new Set();
  const liveRegionSlugs = new Set(
    (regions || [])
      .filter((r) => r && r.status === "live" && r.slug)
      .map((r) => String(r.slug).toLowerCase()),
  );

  for (const loc of locations || []) {
    if (!loc?.slug || !loc?.name) {
      errors.push("Location missing slug or name");
      continue;
    }
    if (seenSlugs.has(loc.slug)) {
      errors.push(`Duplicate location slug: ${loc.slug}`);
    }
    seenSlugs.add(loc.slug);

    if (liveRegionSlugs.size > 0) {
      const reg = String(loc.region || "").toLowerCase();
      if (!reg || !liveRegionSlugs.has(reg)) {
        errors.push(
          `${loc.slug}: missing or non-live region "${loc.region || ""}"`,
        );
      }
    }

    const introKey = String(loc.localOverview || "")
      .trim()
      .toLowerCase();
    if (introKey.length < 120) {
      errors.push(`${loc.slug}: localOverview too thin (<120 chars)`);
    }
    if (seenIntros.has(introKey)) {
      errors.push(`${loc.slug}: duplicate localOverview`);
    }
    seenIntros.add(introKey);

    const localHighlights =
      loc.localHighlights || loc.businessParks || loc.localAreas;
    if (!Array.isArray(localHighlights) || localHighlights.length < 3) {
      errors.push(`${loc.slug}: needs at least 3 named local areas/highlights`);
    }
    if (!Array.isArray(loc.postcodes) || loc.postcodes.length < 2) {
      errors.push(`${loc.slug}: needs at least 2 postcode districts`);
    }
    if (!Array.isArray(loc.faqs) || loc.faqs.length < 3) {
      errors.push(`${loc.slug}: needs at least 3 area-specific FAQs`);
    }

    const p = loc.pricing || {};
    const hasHourly =
      Number.isFinite(Number(p.hourlyLow)) &&
      Number.isFinite(Number(p.hourlyHigh));
    const hasProject =
      Number.isFinite(Number(p.projectLow)) &&
      Number.isFinite(Number(p.projectHigh));
    const hasGeneric =
      Number.isFinite(Number(p.low)) && Number.isFinite(Number(p.high));
    if (!hasHourly && !hasProject && !hasGeneric) {
      errors.push(`${loc.slug}: missing numeric local pricing band`);
    }
  }

  return { ok: errors.length === 0, errors };
}
