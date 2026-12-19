// server/leadgen-db.js
// Runtime table bootstrap + Postgres queries for vertical: "leadgen" hubs.

import crypto from "node:crypto";
import { dbQuery } from "../db.js";

let ensured = false;

export async function ensureLeadgenTables() {
  if (ensured) return;
  await dbQuery(`
    CREATE TABLE IF NOT EXISTS leadgen_partners (
      id TEXT PRIMARY KEY,
      tenant_id TEXT NOT NULL,
      company_name TEXT NOT NULL,
      contact_name TEXT,
      email TEXT NOT NULL,
      phone TEXT,
      locations TEXT[] NOT NULL DEFAULT '{}',
      billing_model TEXT NOT NULL DEFAULT 'per_lead',
      price_gbp INTEGER NOT NULL DEFAULT 75,
      active BOOLEAN NOT NULL DEFAULT true,
      notes TEXT,
      created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
    )
  `);
  await dbQuery(`
    CREATE TABLE IF NOT EXISTS leadgen_enquiries (
      id TEXT PRIMARY KEY,
      tenant_id TEXT NOT NULL,
      location_slug TEXT NOT NULL,
      postcode TEXT NOT NULL,
      company_name TEXT,
      contact_name TEXT NOT NULL,
      email TEXT NOT NULL,
      phone TEXT NOT NULL,
      timeframe TEXT NOT NULL,
      notes TEXT,
      calculator_payload JSONB NOT NULL DEFAULT '{}'::jsonb,
      estimate_low INTEGER NOT NULL DEFAULT 0,
      estimate_high INTEGER NOT NULL DEFAULT 0,
      lead_score INTEGER NOT NULL DEFAULT 0,
      score_breakdown JSONB NOT NULL DEFAULT '{}'::jsonb,
      status TEXT NOT NULL DEFAULT 'new',
      partner_id TEXT REFERENCES leadgen_partners(id) ON DELETE SET NULL,
      forwarded_at TIMESTAMPTZ,
      forwarded_partners JSONB NOT NULL DEFAULT '[]'::jsonb,
      billed_amount_gbp INTEGER,
      consent_text TEXT NOT NULL,
      consent_at TIMESTAMPTZ NOT NULL DEFAULT now(),
      source_path TEXT,
      created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
    )
  `);
  await dbQuery(`
    ALTER TABLE leadgen_enquiries
    ADD COLUMN IF NOT EXISTS forwarded_partners JSONB NOT NULL DEFAULT '[]'::jsonb
  `);
  await dbQuery(`
    CREATE TABLE IF NOT EXISTS leadgen_events (
      tenant_id TEXT NOT NULL,
      event_key TEXT NOT NULL,
      created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
      PRIMARY KEY (tenant_id, event_key)
    )
  `);
  ensured = true;
}

const claimedEventsMemory = new Set();

export async function claimLeadgenEvent(tenantId, eventKey) {
  const cleanTenant = String(tenantId || "").trim();
  const cleanKey = String(eventKey || "").trim();
  if (!cleanTenant || !cleanKey) return false;
  const memKey = `${cleanTenant}:${cleanKey}`;
  if (claimedEventsMemory.has(memKey)) return false;
  claimedEventsMemory.add(memKey);

  try {
    await ensureLeadgenTables();
    const res = await dbQuery(
      `INSERT INTO leadgen_events (tenant_id, event_key)
       VALUES ($1, $2)
       ON CONFLICT (tenant_id, event_key) DO NOTHING
       RETURNING event_key`,
      [cleanTenant, cleanKey],
    );
    if (res && Array.isArray(res.rows)) {
      return res.rows.length > 0;
    }
    return true;
  } catch {
    // Graceful fallback to in-memory dedupe when Postgres is not configured
    return true;
  }
}

export async function releaseLeadgenEvent(tenantId, eventKey) {
  const cleanTenant = String(tenantId || "").trim();
  const cleanKey = String(eventKey || "").trim();
  if (!cleanTenant || !cleanKey) return;
  claimedEventsMemory.delete(`${cleanTenant}:${cleanKey}`);
  try {
    await ensureLeadgenTables();
    await dbQuery(
      `DELETE FROM leadgen_events WHERE tenant_id = $1 AND event_key = $2`,
      [cleanTenant, cleanKey],
    );
  } catch {
    // Ignore when Postgres is not configured
  }
}

export async function findRecentLeadgenEnquiry(
  tenantId,
  { email, postcode, windowHours = 24 } = {},
) {
  await ensureLeadgenTables();
  const cleanEmail = String(email || "")
    .trim()
    .toLowerCase();
  const cleanPostcode = String(postcode || "")
    .trim()
    .toUpperCase()
    .replace(/[\s-]+/g, "");
  if (!cleanEmail || !cleanPostcode) return null;
  const hours = Math.max(1, Math.min(168, Number(windowHours) || 24));
  const result = await dbQuery(
    `SELECT * FROM leadgen_enquiries
     WHERE tenant_id = $1
       AND LOWER(email) = $2
       AND UPPER(REPLACE(REPLACE(postcode, ' ', ''), '-', '')) = $3
       AND created_at >= now() - ($4::int * interval '1 hour')
     ORDER BY created_at DESC
     LIMIT 1`,
    [tenantId, cleanEmail, cleanPostcode, hours],
  );
  return result?.rows?.[0] || null;
}

export async function insertLeadgenEnquiry(tenantId, enquiry) {
  await ensureLeadgenTables();
  const id = crypto.randomUUID();
  const result = await dbQuery(
    `INSERT INTO leadgen_enquiries (
      id, tenant_id, location_slug, postcode, company_name, contact_name,
      email, phone, timeframe, notes, calculator_payload, estimate_low,
      estimate_high, lead_score, score_breakdown, consent_text, source_path
    ) VALUES (
      $1, $2, $3, $4, $5, $6,
      $7, $8, $9, $10, $11::jsonb, $12,
      $13, $14, $15::jsonb, $16, $17
    ) RETURNING *`,
    [
      id,
      tenantId,
      enquiry.location_slug,
      enquiry.postcode,
      enquiry.company_name || null,
      enquiry.contact_name,
      enquiry.email,
      enquiry.phone,
      enquiry.timeframe,
      enquiry.notes || null,
      JSON.stringify(enquiry.calculator_payload || {}),
      enquiry.estimate_low,
      enquiry.estimate_high,
      enquiry.lead_score,
      JSON.stringify(enquiry.score_breakdown || {}),
      enquiry.consent_text,
      enquiry.source_path || "/",
    ],
  );
  return result?.rows?.[0] || { id, ...enquiry };
}

export async function listLeadgenEnquiries(
  tenantId,
  { status, locationSlug } = {},
) {
  await ensureLeadgenTables();
  const clauses = ["e.tenant_id = $1"];
  const params = [tenantId];
  if (
    status &&
    ["new", "sent_to_partner", "billed", "archived"].includes(status)
  ) {
    params.push(status);
    clauses.push(`e.status = $${params.length}`);
  }
  if (locationSlug && /^[a-z0-9-]+$/.test(locationSlug)) {
    params.push(locationSlug);
    clauses.push(`e.location_slug = $${params.length}`);
  }
  const result = await dbQuery(
    `SELECT e.*, p.company_name AS partner_company, p.email AS partner_email
     FROM leadgen_enquiries e
     LEFT JOIN leadgen_partners p ON p.id = e.partner_id
     WHERE ${clauses.join(" AND ")}
     ORDER BY e.created_at DESC
     LIMIT 300`,
    params,
  );
  return result?.rows || [];
}

export async function getLeadgenEnquiry(tenantId, id) {
  await ensureLeadgenTables();
  const result = await dbQuery(
    "SELECT * FROM leadgen_enquiries WHERE tenant_id = $1 AND id = $2",
    [tenantId, id],
  );
  return result?.rows?.[0] || null;
}

export async function updateLeadgenEnquiry(tenantId, id, patch) {
  await ensureLeadgenTables();
  const allowedStatus = ["new", "sent_to_partner", "billed", "archived"];
  const sets = ["updated_at = now()"];
  const params = [tenantId, id];

  if (patch.status && allowedStatus.includes(patch.status)) {
    params.push(patch.status);
    sets.push(`status = $${params.length}`);
  }
  if (patch.partner_id !== undefined) {
    params.push(patch.partner_id || null);
    sets.push(`partner_id = $${params.length}`);
  }
  if (patch.forwarded_at !== undefined) {
    params.push(patch.forwarded_at);
    sets.push(`forwarded_at = $${params.length}`);
  }
  if (patch.forwarded_partners !== undefined) {
    params.push(JSON.stringify(patch.forwarded_partners || []));
    sets.push(`forwarded_partners = $${params.length}::jsonb`);
  }
  if (patch.billed_amount_gbp !== undefined) {
    const amt = Number.parseInt(String(patch.billed_amount_gbp), 10);
    params.push(Number.isFinite(amt) && amt >= 0 ? amt : null);
    sets.push(`billed_amount_gbp = $${params.length}`);
  }

  const result = await dbQuery(
    `UPDATE leadgen_enquiries SET ${sets.join(", ")} WHERE tenant_id = $1 AND id = $2 RETURNING *`,
    params,
  );
  return result?.rows?.[0] || null;
}

export async function reserveLeadgenForwardSlot(
  tenantId,
  id,
  entry,
  maxPartners = 3,
) {
  await ensureLeadgenTables();
  const result = await dbQuery(
    `UPDATE leadgen_enquiries
     SET forwarded_partners = (
           CASE
             WHEN jsonb_array_length(forwarded_partners) > 0 THEN forwarded_partners
             WHEN partner_id IS NOT NULL THEN jsonb_build_array(
               jsonb_build_object(
                 'partner_id', partner_id,
                 'company_name', '',
                 'email', '',
                 'forwarded_at', forwarded_at
               )
             )
             ELSE '[]'::jsonb
           END
         ) || $3::jsonb,
         partner_id = COALESCE(partner_id, $4),
         forwarded_at = COALESCE(forwarded_at, $5::timestamptz),
         status = CASE
           WHEN status IN ('billed', 'archived') THEN status
           ELSE 'sent_to_partner'
         END,
         updated_at = now()
     WHERE tenant_id = $1
       AND id = $2
       AND (
         CASE
           WHEN jsonb_array_length(forwarded_partners) > 0 THEN jsonb_array_length(forwarded_partners)
           WHEN partner_id IS NOT NULL THEN 1
           ELSE 0
         END
       ) < $6
       AND (partner_id IS DISTINCT FROM $4 OR jsonb_array_length(forwarded_partners) > 0)
       AND NOT EXISTS (
         SELECT 1
         FROM jsonb_array_elements(forwarded_partners) elem
         WHERE elem->>'partner_id' = $4
       )
     RETURNING *`,
    [
      tenantId,
      id,
      JSON.stringify([entry]),
      String(entry.partner_id),
      entry.forwarded_at,
      maxPartners,
    ],
  );
  return result?.rows?.[0] || null;
}

export async function releaseLeadgenForwardSlot(
  tenantId,
  id,
  partnerId,
  previousStatus,
) {
  await ensureLeadgenTables();
  const result = await dbQuery(
    `UPDATE leadgen_enquiries
     SET forwarded_partners = COALESCE(
           (
             SELECT jsonb_agg(elem)
             FROM jsonb_array_elements(forwarded_partners) elem
             WHERE elem->>'partner_id' <> $3
           ),
           '[]'::jsonb
         ),
         partner_id = CASE WHEN partner_id = $3 THEN NULL ELSE partner_id END,
         forwarded_at = CASE WHEN partner_id = $3 THEN NULL ELSE forwarded_at END,
         status = CASE
           WHEN status IN ('billed', 'archived') THEN status
           ELSE $4
         END,
         updated_at = now()
     WHERE tenant_id = $1 AND id = $2
     RETURNING *`,
    [tenantId, id, String(partnerId), String(previousStatus || "new")],
  );
  return result?.rows?.[0] || null;
}

export async function listLeadgenPartners(tenantId) {
  await ensureLeadgenTables();
  const result = await dbQuery(
    "SELECT * FROM leadgen_partners WHERE tenant_id = $1 ORDER BY active DESC, company_name ASC",
    [tenantId],
  );
  return result?.rows || [];
}

export async function getLeadgenPartner(tenantId, id) {
  await ensureLeadgenTables();
  const result = await dbQuery(
    "SELECT * FROM leadgen_partners WHERE tenant_id = $1 AND id = $2",
    [tenantId, id],
  );
  return result?.rows?.[0] || null;
}

export async function upsertLeadgenPartner(tenantId, partner) {
  await ensureLeadgenTables();
  const id = partner.id || crypto.randomUUID();
  const locations = Array.isArray(partner.locations)
    ? partner.locations
        .map((s) =>
          String(s || "")
            .trim()
            .toLowerCase(),
        )
        .filter((s) => /^[a-z0-9-]+$/.test(s))
    : [];
  const billingModel =
    partner.billing_model === "retainer" ? "retainer" : "per_lead";
  const rawPrice = partner.price_gbp;
  const parsedPrice =
    rawPrice === "" || rawPrice === null || rawPrice === undefined
      ? 75
      : Number.parseInt(String(rawPrice), 10);
  const priceGbp = Number.isFinite(parsedPrice) ? Math.max(0, parsedPrice) : 75;
  const active = partner.active !== false;

  const result = await dbQuery(
    `INSERT INTO leadgen_partners (
      id, tenant_id, company_name, contact_name, email, phone,
      locations, billing_model, price_gbp, active, notes
    ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)
    ON CONFLICT (id) DO UPDATE SET
      company_name = EXCLUDED.company_name,
      contact_name = EXCLUDED.contact_name,
      email = EXCLUDED.email,
      phone = EXCLUDED.phone,
      locations = EXCLUDED.locations,
      billing_model = EXCLUDED.billing_model,
      price_gbp = EXCLUDED.price_gbp,
      active = EXCLUDED.active,
      notes = EXCLUDED.notes,
      updated_at = now()
    WHERE leadgen_partners.tenant_id = $2
    RETURNING *`,
    [
      id,
      tenantId,
      String(partner.company_name || "")
        .trim()
        .slice(0, 140),
      String(partner.contact_name || "")
        .trim()
        .slice(0, 100) || null,
      String(partner.email || "")
        .trim()
        .toLowerCase()
        .slice(0, 160),
      String(partner.phone || "")
        .trim()
        .slice(0, 40) || null,
      locations,
      billingModel,
      priceGbp,
      active,
      String(partner.notes || "")
        .trim()
        .slice(0, 600) || null,
    ],
  );
  return result?.rows?.[0] || null;
}

export async function getLeadgenHubDigestStats(
  tenantId,
  now = new Date(),
  { pack = null } = {},
) {
  await ensureLeadgenTables();
  const nowIso = (now instanceof Date ? now : new Date()).toISOString();
  const [enqRes, areaRes, partnerRes] = await Promise.all([
    dbQuery(
      `SELECT
         COUNT(*)::int AS total_count,
         COUNT(*) FILTER (WHERE created_at >= ($2::timestamptz - interval '7 days'))::int AS week_count,
         COUNT(*) FILTER (
           WHERE created_at >= ($2::timestamptz - interval '7 days')
             AND (
               COALESCE(calculator_payload->'attribution'->>'msclkid', '') <> ''
               OR COALESCE(calculator_payload->'attribution'->>'gclid', '') <> ''
               OR LOWER(COALESCE(calculator_payload->'attribution'->>'utm_medium', '')) IN ('cpc', 'ppc', 'paid', 'paid_search', 'bing')
               OR LOWER(COALESCE(calculator_payload->'attribution'->>'utm_source', '')) IN ('bing', 'microsoft', 'google_ads', 'ads')
             )
         )::int AS paid_week_count,
         COALESCE(SUM(billed_amount_gbp) FILTER (WHERE updated_at >= ($2::timestamptz - interval '7 days') AND status = 'billed'), 0)::int AS billed_week_gbp,
         COUNT(*) FILTER (
           WHERE status = 'new'
             AND forwarded_at IS NULL
             AND created_at <= ($2::timestamptz - interval '24 hours')
         )::int AS unforwarded_over_24h
       FROM leadgen_enquiries
       WHERE tenant_id = $1`,
      [tenantId, nowIso],
    ),
    dbQuery(
      `SELECT DISTINCT LOWER(location_slug) AS location_slug
       FROM leadgen_enquiries
       WHERE tenant_id = $1
         AND status <> 'archived'
         AND location_slug IS NOT NULL
         AND location_slug <> ''`,
      [tenantId],
    ),
    dbQuery(
      `SELECT locations
       FROM leadgen_partners
       WHERE tenant_id = $1 AND active = true`,
      [tenantId],
    ),
  ]);

  const row = enqRes?.rows?.[0] || {};
  const weekCount = Number(row.week_count) || 0;
  const paidWeek = Number(row.paid_week_count) || 0;
  const organicWeek = Math.max(0, weekCount - paidWeek);

  const activePartners = partnerRes?.rows || [];
  const enquiryAreas = (areaRes?.rows || [])
    .map((r) =>
      String(r.location_slug || "")
        .trim()
        .toLowerCase(),
    )
    .filter((s) => s && s !== "uk");
  const areasMissingPartners = computeAreasMissingPartners({
    enquiryAreas,
    activePartners,
    pack,
  });

  return {
    enquiriesThisWeek: weekCount,
    enquiriesTotal: Number(row.total_count) || 0,
    organicThisWeek: organicWeek,
    paidThisWeek: paidWeek,
    billedThisWeekGbp: Number(row.billed_week_gbp) || 0,
    unforwardedOver24h: Number(row.unforwarded_over_24h) || 0,
    areasMissingPartners,
  };
}

export function computeAreasMissingPartners({
  enquiryAreas = [],
  activePartners = [],
  pack = null,
} = {}) {
  const hasCatchAllPartner = activePartners.some(
    (p) => !Array.isArray(p.locations) || p.locations.length === 0,
  );
  if (hasCatchAllPartner) return [];

  const coveredSet = new Set();
  for (const p of activePartners) {
    if (Array.isArray(p.locations)) {
      for (const loc of p.locations) {
        const clean = String(loc || "")
          .trim()
          .toLowerCase();
        if (clean) coveredSet.add(clean);
      }
    }
  }

  const regionToLocationSlugs = new Map();
  if (pack && Array.isArray(pack.locations)) {
    for (const loc of pack.locations) {
      const reg = String(loc?.region || "")
        .trim()
        .toLowerCase();
      const slug = String(loc?.slug || "")
        .trim()
        .toLowerCase();
      if (!reg || !slug) continue;
      if (!regionToLocationSlugs.has(reg)) {
        regionToLocationSlugs.set(reg, []);
      }
      regionToLocationSlugs.get(reg).push(slug);
    }
  }

  return enquiryAreas
    .filter((area) => {
      if (coveredSet.has(area)) return false;
      const childSlugs = regionToLocationSlugs.get(area);
      if (childSlugs && childSlugs.some((slug) => coveredSet.has(slug))) {
        return false;
      }
      return true;
    })
    .sort();
}
