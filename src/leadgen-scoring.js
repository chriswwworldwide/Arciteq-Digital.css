// src/leadgen-scoring.js
// Validates lead-gen quote submissions (honeypot, strict B2B rules, GDPR
// consent), computes a transparent 0-100 lead score, and builds plain-text
// owner alert & partner forwarding emails.

import { isValidEmail, normalizeEmail } from "./data-stitch.js";
import { runLeadgenCalculator } from "./leadgen-calculator.js";

const FREE_EMAIL_DOMAINS = new Set([
  "gmail.com",
  "googlemail.com",
  "yahoo.com",
  "yahoo.co.uk",
  "hotmail.com",
  "hotmail.co.uk",
  "outlook.com",
  "live.com",
  "live.co.uk",
  "icloud.com",
  "me.com",
  "aol.com",
  "btinternet.com",
  "sky.com",
  "virginmedia.com",
  "proton.me",
  "protonmail.com",
]);

const UK_POSTCODE_RE = /^[A-Z]{1,2}\d[A-Z\d]?\s*\d[A-Z]{2}$/i;
const UK_OUTWARD_RE = /^[A-Z]{1,2}\d[A-Z\d]?$/i;

function cleanText(value, maxLen = 200) {
  return String(value ?? "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, maxLen);
}

export function isBusinessEmail(email) {
  const norm = normalizeEmail(email);
  const at = norm.lastIndexOf("@");
  if (at < 1) return false;
  const domain = norm.slice(at + 1).toLowerCase();
  return Boolean(domain) && !FREE_EMAIL_DOMAINS.has(domain);
}

export function normalizeUkPostcode(value) {
  const raw = String(value || "")
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, "");
  if (raw.length >= 5 && raw.length <= 7) {
    return `${raw.slice(0, -3)} ${raw.slice(-3)}`;
  }
  return cleanText(value, 16).toUpperCase();
}

const ATTRIBUTION_KEYS = [
  "utm_source",
  "utm_medium",
  "utm_campaign",
  "utm_term",
  "utm_content",
  "msclkid",
  "gclid",
  "referrer",
  "landing_path",
];

export function sanitizeAttribution(raw) {
  if (!raw || typeof raw !== "object") return null;
  const out = {};
  for (const key of ATTRIBUTION_KEYS) {
    const val = cleanText(raw[key], key === "referrer" ? 300 : 160);
    if (val) out[key] = val;
  }
  return Object.keys(out).length ? out : null;
}

function formatPreferredContactLabel(value) {
  return String(value || "").toLowerCase() === "email-first"
    ? "Email first"
    : "Phone or email";
}

function formatSituationLabel(site, value) {
  const clean = cleanText(value, 80);
  if (!clean) return "";
  const match = (site?.situationOptions || []).find(
    (opt) => String(opt.value || "").toLowerCase() === clean.toLowerCase(),
  );
  return match?.label || clean;
}

function formatAttributionSummary(attribution, sourcePath) {
  if (!attribution || typeof attribution !== "object") {
    return sourcePath ? `Organic / Direct (${sourcePath})` : "Organic / Direct";
  }
  const parts = [];
  if (attribution.msclkid || attribution.utm_source === "bing") {
    parts.push("Bing Ads");
  } else if (attribution.gclid || attribution.utm_source === "google") {
    parts.push("Google Ads");
  } else if (attribution.utm_source) {
    parts.push(
      attribution.utm_medium
        ? `${attribution.utm_source} / ${attribution.utm_medium}`
        : attribution.utm_source,
    );
  }
  if (attribution.utm_campaign)
    parts.push(`campaign: ${attribution.utm_campaign}`);
  if (attribution.utm_term) parts.push(`keyword: "${attribution.utm_term}"`);
  if (attribution.msclkid) parts.push("msclkid");
  if (attribution.gclid) parts.push("gclid");
  if (!parts.length && attribution.referrer) {
    parts.push(`ref: ${attribution.referrer}`);
  }
  const landing = attribution.landing_path || sourcePath;
  if (landing) parts.push(`landing: ${landing}`);
  return parts.join(" · ") || "Organic / Direct";
}

export function validateLeadgenEnquiry(body, { site, location } = {}) {
  if (!body || typeof body !== "object") {
    return { error: "Invalid request payload" };
  }

  // Honeypot: silently accept bot submissions without storing or emailing.
  if (String(body.website_url || body.hp || "").trim()) {
    return { honeypot: true };
  }

  const b2bOnly = site?.b2bOnly !== false;
  const calculatorType = site?.calculatorType || "office-cleaning";

  const premisesType = cleanText(
    body.premisesType ||
      body.calculator?.premisesType ||
      (b2bOnly ? "office" : "residential"),
    40,
  ).toLowerCase();
  if (b2bOnly && ["domestic", "residential", "home"].includes(premisesType)) {
    return {
      error:
        site?.b2bBlockedError ||
        "This hub only matches commercial business enquiries — we cannot quote for domestic residential requests.",
    };
  }

  const companyName = cleanText(body.companyName, 120);
  if (b2bOnly && companyName.length < 2) {
    return { error: "Please enter your company or organisation name." };
  }

  const contactName = cleanText(body.contactName, 100);
  if (contactName.length < 2) {
    return { error: "Please enter your name." };
  }

  const email = normalizeEmail(body.email);
  if (!email || !isValidEmail(email)) {
    return { error: "Please enter a valid email address." };
  }

  const phone = cleanText(body.phone, 32).replace(/[^\d+\s()-]/g, "");
  if (phone.replace(/\D/g, "").length < 9) {
    return { error: "Please enter a valid UK contact phone number." };
  }

  const postcode = normalizeUkPostcode(body.postcode);
  if (!UK_POSTCODE_RE.test(postcode) && !UK_OUTWARD_RE.test(postcode)) {
    return { error: "Please enter a valid UK postcode (e.g. RG1 3EU)." };
  }

  const consentAccepted =
    body.gdprConsent === true ||
    body.gdprConsent === "true" ||
    body.gdprConsent === "on";
  if (!consentAccepted) {
    return {
      error:
        "Please confirm consent so we can share your enquiry with up to 3 vetted local specialists.",
    };
  }

  const consentText = cleanText(
    site?.gdprConsentText ||
      "I agree to my enquiry being shared with up to 3 vetted local specialists to provide quotes.",
    400,
  );

  const timeframe = cleanText(body.timeframe || "within-30-days", 40);
  const notes = cleanText(body.notes, 1000);
  const locationSlug = cleanText(
    body.locationSlug || location?.slug || "uk",
    60,
  ).toLowerCase();

  const calcResult = runLeadgenCalculator(
    calculatorType,
    { ...(body.calculator || {}), premisesType },
    location?.pricing || site?.defaultPricing || {},
  );
  if (!calcResult.ok) {
    return { error: calcResult.message || "Invalid calculator inputs." };
  }

  const estimate = calcResult.estimate || {
    low: calcResult.monthlyEstimate?.low,
    high: calcResult.monthlyEstimate?.high,
    unit: site?.estimateUnit || "month",
  };

  const scoring = scoreLeadgenEnquiry({
    email,
    companyName,
    timeframe,
    estimateLow: estimate.low,
    estimateHigh: estimate.high,
    estimateUnit: estimate.unit || site?.estimateUnit || "month",
    notes,
    b2bOnly,
  });

  const situation = cleanText(body.situation || "", 80);
  const preferredContactRaw = String(body.preferredContact || "")
    .trim()
    .toLowerCase();
  const preferredContact =
    preferredContactRaw === "email-first" ? "email-first" : "phone-or-email";
  const attribution = sanitizeAttribution(body.attribution);

  const calculatorPayload = {
    ...(calcResult.inputs || {}),
    ...(situation ? { situation } : {}),
    preferredContact,
    ...(attribution ? { attribution } : {}),
  };

  return {
    ok: true,
    enquiry: {
      location_slug: locationSlug,
      postcode,
      company_name: companyName,
      contact_name: contactName,
      email,
      phone,
      timeframe,
      notes,
      calculator_payload: calculatorPayload,
      estimate_low: estimate.low,
      estimate_high: estimate.high,
      lead_score: scoring.score,
      score_breakdown: scoring.breakdown,
      consent_text: consentText,
      source_path: cleanText(body.sourcePath || "/", 200),
    },
  };
}

export function scoreLeadgenEnquiry({
  email,
  companyName,
  timeframe,
  estimateLow,
  estimateUnit = "month",
  notes,
  b2bOnly = true,
}) {
  const breakdown = {};
  let score = b2bOnly ? 20 : 35;

  if (b2bOnly) {
    const workEmail = isBusinessEmail(email);
    breakdown.work_email = workEmail ? 25 : 5;
    score += breakdown.work_email;
    breakdown.company_named = companyName && companyName.length >= 2 ? 10 : 0;
    score += breakdown.company_named;
  }

  const val = Number(estimateLow) || 0;
  if (estimateUnit === "project") {
    if (val >= 10000) breakdown.project_value = 35;
    else if (val >= 6000) breakdown.project_value = 28;
    else if (val >= 3000) breakdown.project_value = 20;
    else breakdown.project_value = 12;
    score += breakdown.project_value;
  } else {
    if (val >= 1500) breakdown.contract_value = 25;
    else if (val >= 800) breakdown.contract_value = 20;
    else if (val >= 450) breakdown.contract_value = 14;
    else breakdown.contract_value = 8;
    score += breakdown.contract_value;
  }

  const tf = String(timeframe || "").toLowerCase();
  if (tf === "asap" || tf === "within-14-days") breakdown.urgency = 15;
  else if (tf === "within-30-days") breakdown.urgency = 11;
  else if (tf === "1-3-months") breakdown.urgency = 7;
  else breakdown.urgency = 4;
  score += breakdown.urgency;

  breakdown.notes_detail = notes && notes.length >= 25 ? 5 : 0;
  score += breakdown.notes_detail;

  return { score: Math.min(100, score), breakdown };
}

function getEstimateLabels(site) {
  const unit =
    site?.estimateUnit ||
    (site?.calculatorType === "office-cleaning" ? "month" : "project");
  if (unit === "project") {
    return {
      shortSuffix: " guide",
      longSuffix: " (project guide)",
      partnerBudgetLabel: "Estimated project budget shown on calculator",
    };
  }
  return {
    shortSuffix: "/mo",
    longSuffix: "/month",
    partnerBudgetLabel: "Estimated monthly budget shown on calculator",
  };
}

function formatScopeLines(
  calculatorType,
  spec = {},
  { forPartner = false } = {},
) {
  if (calculatorType === "office-cleaning") {
    const lines = forPartner
      ? [
          `Premises: ${spec.premisesType || "office"}, approx. ${spec.sqFt || "?"} sq ft (~${spec.desks || "?"} desks)`,
          `Frequency: ${spec.visitsPerWeek || "?"} visits/week | Washrooms: ${spec.washrooms ?? "?"} | Kitchens: ${spec.kitchens ?? "?"}`,
        ]
      : [
          `Scope: ${spec.premisesType || "office"}, ~${spec.sqFt || "?"} sq ft (${spec.desks || "?"} desks), ${spec.visitsPerWeek || "?"}x/week, ${spec.washrooms ?? "?"} washrooms, ${spec.kitchens ?? "?"} kitchens`,
        ];
    lines.push(
      `Shift: ${spec.outOfHours ? "Out-of-hours (early morning / evening)" : "Standard business hours"}`,
    );
    if (forPartner) {
      if (spec.addons?.length) {
        lines.push(`Requested add-ons: ${spec.addons.join(", ")}`);
      }
    } else {
      lines.push(
        spec.addons?.length
          ? `Add-ons: ${spec.addons.join(", ")}`
          : "Add-ons: none",
      );
    }
    return lines;
  }

  if (calculatorType === "septic-gbr") {
    const dischargeLabels = {
      watercourse: "Watercourse / ditch / stream (GBR upgrade required)",
      "drainage-field": "Verified BS 6297 drainage field",
      "soakaway-pit": "Older soakaway pit / brick chamber (non-compliant)",
      cesspool: "Sealed cesspool",
      unknown: "Not sure / needs survey",
    };
    const scopeLabels = {
      "full-stp-upgrade": "Full sewage treatment plant upgrade",
      "drainage-field": "New BS 6297 drainage field / soakaway",
      "survey-inspection": "Homebuyer / GBR compliance survey",
    };
    const groundLabels = {
      permeable: "Chalk / sand / permeable soil",
      clay: "Heavy clay / high water table",
      unknown: "Not sure",
    };
    return [
      `Property: ${spec.bedrooms || "?"} bedrooms (recommended ${spec.recommendedPe || 6} PE system) | Ground: ${groundLabels[spec.groundType] || spec.groundType || "Unknown"}`,
      `Discharge: ${dischargeLabels[spec.dischargeType] || spec.dischargeType || "Unknown"} | Tank age: ${spec.tankAge || "Unknown"}`,
      `Requested work: ${scopeLabels[spec.projectScope] || spec.projectScope || "Sewage treatment upgrade"} | GBR status: ${spec.complianceStatus || "check"}`,
    ];
  }

  if (calculatorType === "conservatory-roof") {
    const styleLabels = {
      "lean-to": "Lean-To / Mediterranean",
      edwardian: "Edwardian / Georgian",
      victorian: "Victorian",
      gable: "Gable-End",
      "p-shape": "P-Shape / T-Shape",
    };
    const roofLabels = {
      "tiled-warm": "Lightweight tiled warm roof (solid)",
      "tiled-velux": "Lightweight tiled warm roof + Velux windows",
      "hybrid-solid": "Hybrid solid roof with glazing panels",
      "thermal-glass": "Solar-control thermal glass roof",
    };
    const finishLabels =
      spec.roofType === "thermal-glass"
        ? {
            "plastered-standard": "Keep existing frames (thermal glass swap)",
            "glass-swap": "Keep existing frames (thermal glass swap)",
            "frame-upgrade": "Reinforce / upgrade frames + thermal glass roof",
            "shell-only": "Keep existing frames (thermal glass swap)",
          }
        : {
            "plastered-standard":
              "Keep existing frames + plastered ceiling & LEDs",
            "frame-upgrade": "Reinforce / upgrade frames + plastered ceiling",
            "shell-only": "Roof replacement only (no internal plastering)",
          };
    return [
      `Conservatory: ${styleLabels[spec.conservatoryStyle] || spec.conservatoryStyle || "Edwardian"}, approx. ${spec.footprintSqm || 12} m² (current roof: ${spec.currentRoof || "polycarbonate"})`,
      `Replacement roof: ${roofLabels[spec.roofType] || spec.roofType || "Lightweight tiled warm roof"}`,
      `Finish: ${finishLabels[spec.frameFinish] || spec.frameFinish || (spec.roofType === "thermal-glass" ? "Thermal glass swap" : "Plastered ceiling")} | Building Regs: ${spec.buildingRegsStatus || "regs-required"}`,
    ];
  }

  const META_SPEC_KEYS = new Set([
    "situation",
    "preferredContact",
    "attribution",
  ]);
  const entries = Object.entries(spec || {}).filter(
    ([k, v]) =>
      !META_SPEC_KEYS.has(k) && v !== undefined && v !== null && v !== "",
  );
  if (!entries.length) return ["Scope: standard enquiry"];
  return [
    `Scope: ${entries
      .map(([k, v]) => `${k}: ${Array.isArray(v) ? v.join(", ") : String(v)}`)
      .join(" | ")}`,
  ];
}

export function formatOwnerAlertEmail({ site, enquiry, deskUrl }) {
  const brand = site?.brandName || "Lead-Gen Hub";
  const b2bOnly = site?.b2bOnly !== false;
  const calculatorType = site?.calculatorType || "office-cleaning";
  const est = getEstimateLabels(site);
  const subject = `[${brand}] New lead (Score ${enquiry.lead_score}/100) — ${enquiry.postcode} (£${enquiry.estimate_low}–£${enquiry.estimate_high}${est.shortSuffix})`;
  const spec = enquiry.calculator_payload || {};
  const emailTag = b2bOnly
    ? ` (${isBusinessEmail(enquiry.email) ? "Work email" : "Freemail"})`
    : "";
  const situationLabel = formatSituationLabel(site, spec.situation);
  const preferredContactLabel = formatPreferredContactLabel(
    spec.preferredContact,
  );
  const attributionLine = formatAttributionSummary(
    spec.attribution,
    enquiry.source_path,
  );

  const lines = [
    `New ${b2bOnly ? "B2B" : "UK"} enquiry received on ${brand}`,
    "",
    `Score: ${enquiry.lead_score}/100${emailTag}`,
    `Area: ${enquiry.location_slug} | Postcode: ${enquiry.postcode}`,
    `Ballpark: £${enquiry.estimate_low}–£${enquiry.estimate_high}${est.longSuffix}`,
    `Source: ${attributionLine}`,
    "",
    ...(b2bOnly || enquiry.company_name
      ? [`Company: ${enquiry.company_name || "—"}`]
      : []),
    `Contact: ${enquiry.contact_name}`,
    `Email: ${enquiry.email}`,
    `Phone: ${enquiry.phone}`,
    `Preferred contact: ${preferredContactLabel}`,
    `Timeframe: ${enquiry.timeframe}`,
    ...(situationLabel ? [`Current situation: ${situationLabel}`] : []),
    "",
    ...formatScopeLines(calculatorType, spec, { forPartner: false }),
    enquiry.notes ? `Notes: ${enquiry.notes}` : "Notes: none",
    "",
    `GDPR consent logged: ${enquiry.consent_text}`,
    deskUrl ? `Open Lead Desk: ${deskUrl}` : "",
  ].filter((l) => l !== undefined);

  return { subject, body: lines.join("\n") };
}

export function formatOwnerWhatsappAlert({
  site,
  enquiry,
  refId = "",
  deskUrl = "",
}) {
  const brand = site?.brandName || "Lead-Gen Hub";
  const est = getEstimateLabels(site);
  const refTag = refId ? ` [${refId}]` : "";
  const contact = enquiry.company_name
    ? `${enquiry.contact_name} (${enquiry.company_name})`
    : enquiry.contact_name || "Unknown contact";
  const contactBits = [
    enquiry.phone ? `Tel: ${enquiry.phone}` : "",
    enquiry.email ? `Email: ${enquiry.email}` : "",
  ].filter(Boolean);

  const lines = [
    `New ${brand} lead${refTag}`,
    `Score: ${enquiry.lead_score}/100 | ${enquiry.postcode}`,
    `Est: £${enquiry.estimate_low}–£${enquiry.estimate_high}${est.shortSuffix}`,
    `Contact: ${contact}`,
    ...(contactBits.length ? [contactBits.join(" | ")] : []),
    ...(deskUrl ? [`Desk: ${deskUrl}`] : []),
  ];
  return lines.join("\n");
}

export function formatPartnerForwardEmail({ site, enquiry, partner }) {
  const brand = site?.brandName || "Lead-Gen Hub";
  const b2bOnly = site?.b2bOnly !== false;
  const calculatorType = site?.calculatorType || "office-cleaning";
  const serviceLabel =
    site?.serviceLabel ||
    site?.serviceName ||
    (calculatorType === "office-cleaning"
      ? "Commercial office cleaning"
      : "UK specialist quote");
  const specialistLabel =
    site?.specialistLabel ||
    (b2bOnly
      ? "vetted local commercial specialists"
      : "vetted local specialists");
  const est = getEstimateLabels(site);
  const spec = enquiry.calculator_payload || {};
  const situationLabel = formatSituationLabel(site, spec.situation);
  const preferredContactLabel = formatPreferredContactLabel(
    spec.preferredContact,
  );
  const subject = `${serviceLabel} enquiry (${enquiry.postcode}) — via ${brand}`;
  const lines = [
    `Hi ${partner.contact_name || partner.company_name},`,
    "",
    `Here is a new verified ${b2bOnly ? "B2B " : ""}${serviceLabel.toLowerCase()} enquiry from ${brand}:`,
    "",
    ...(b2bOnly || enquiry.company_name
      ? [`Company: ${enquiry.company_name || "—"}`]
      : []),
    `Contact: ${enquiry.contact_name}`,
    `Phone: ${enquiry.phone}`,
    `Email: ${enquiry.email}`,
    `Preferred contact: ${preferredContactLabel}`,
    `Postcode: ${enquiry.postcode} (Area: ${enquiry.location_slug})`,
    `Target start: ${enquiry.timeframe}`,
    ...(situationLabel ? [`Current situation: ${situationLabel}`] : []),
    "",
    `${est.partnerBudgetLabel}: £${enquiry.estimate_low}–£${enquiry.estimate_high}${est.longSuffix}`,
    ...formatScopeLines(calculatorType, spec, { forPartner: true }),
    enquiry.notes ? `Additional notes: ${enquiry.notes}` : "",
    "",
    `The enquirer explicitly consented to be contacted by up to 3 ${specialistLabel}.`,
    "",
    `Sent via ${brand}`,
  ].filter((l) => l !== "");

  return { subject, body: lines.join("\n") };
}

export function formatBuyerConfirmationEmail({
  site,
  enquiry,
  refId,
  inLiveRegion = true,
}) {
  const brand = site?.brandName || "Lead-Gen Hub";
  const calculatorType = site?.calculatorType || "office-cleaning";
  const est = getEstimateLabels(site);
  const spec = enquiry.calculator_payload || {};
  const situationLabel = formatSituationLabel(site, spec.situation);
  const preferredContactLabel = formatPreferredContactLabel(
    spec.preferredContact,
  );
  const reference =
    refId ||
    String(enquiry.id || "")
      .slice(0, 8)
      .toUpperCase() ||
    "LOGGED";
  const subject = `Your ${brand} quote request (Ref: ${reference})`;

  const nextSteps = inLiveRegion
    ? [
        "What happens next:",
        "1. We review your brief to ensure it matches local specialists covering your postcode.",
        "2. We introduce your specification to up to 3 vetted local firms (never more than 3).",
        `3. Matched firms contact you (${preferredContactLabel.toLowerCase()}) to confirm details and provide like-for-like quotes.`,
      ]
    : [
        "What happens next:",
        site?.outOfRegionNotice ||
          "Your postcode is outside our currently live regional hubs, so we have logged your brief for upcoming Wave 2 regional coverage rather than promising immediate local quotes.",
      ];

  const lines = [
    `Hi ${enquiry.contact_name},`,
    "",
    `Thank you for using ${brand}. We have logged your enquiry.`,
    "",
    `Reference: ${reference}`,
    `Postcode: ${enquiry.postcode}`,
    `Saved guide estimate: £${enquiry.estimate_low}–£${enquiry.estimate_high}${est.longSuffix}`,
    `Target timeframe: ${enquiry.timeframe}`,
    ...(situationLabel ? [`Current situation: ${situationLabel}`] : []),
    `Preferred contact: ${preferredContactLabel}`,
    "",
    ...formatScopeLines(calculatorType, spec, { forPartner: false }),
    "",
    ...nextSteps,
    "",
    `Questions? Reply or email ${site?.contactEmail || "enquiries@cleandeskuk.co.uk"}.`,
    `${brand}`,
  ];

  return { subject, body: lines.join("\n") };
}

export function getIsoWeekKey(inputDate = new Date()) {
  const d =
    inputDate instanceof Date && !Number.isNaN(inputDate.getTime())
      ? new Date(
          Date.UTC(
            inputDate.getUTCFullYear(),
            inputDate.getUTCMonth(),
            inputDate.getUTCDate(),
          ),
        )
      : new Date();
  const dayNum = d.getUTCDay() || 7;
  d.setUTCDate(d.getUTCDate() + 4 - dayNum);
  const yearStart = new Date(Date.UTC(d.getUTCFullYear(), 0, 1));
  const weekNo = Math.ceil(((d - yearStart) / 86400000 + 1) / 7);
  return `${d.getUTCFullYear()}-W${String(weekNo).padStart(2, "0")}`;
}

export function formatWeeklyLeadgenDigest({
  hubs = [],
  weekKey = getIsoWeekKey(new Date()),
  generatedAt = new Date().toISOString().slice(0, 10),
} = {}) {
  const safeHubs = Array.isArray(hubs) ? hubs : [];
  const totalThisWeek = safeHubs.reduce(
    (sum, h) => sum + (Number(h.enquiriesThisWeek) || 0),
    0,
  );
  const totalBilledWeek = safeHubs.reduce(
    (sum, h) => sum + (Number(h.billedThisWeekGbp) || 0),
    0,
  );

  const needsAction = [];
  for (const h of safeHubs) {
    const brand = h.brandName || h.tenantId || "Leadgen Hub";
    const unforwarded = Number(h.unforwardedOver24h) || 0;
    if (unforwarded > 0) {
      needsAction.push(
        `- [${brand}] ${unforwarded} enquiry${unforwarded === 1 ? "" : "ies"} unforwarded >24h — review in ${h.deskUrl || "/desk/"}`,
      );
    }
    const missingAreas = Array.isArray(h.areasMissingPartners)
      ? h.areasMissingPartners.filter(Boolean)
      : [];
    if (missingAreas.length > 0) {
      needsAction.push(
        `- [${brand}] Areas with enquiries but 0 active partners: ${missingAreas.join(", ")}`,
      );
    }
    if ((Number(h.scheduledGuidesCount) || 0) === 0) {
      needsAction.push(
        `- [${brand}] Guide queue empty (0 scheduled) — ready to queue next 4–6 guides or check Wave 2 gates`,
      );
    }
  }

  const subject = `[UK Leadgen Portfolio] Weekly Summary (${weekKey}) — ${totalThisWeek} enquir${totalThisWeek === 1 ? "y" : "ies"}${needsAction.length ? ` · ${needsAction.length} needs action` : ""}`;

  const lines = [
    `UK Leadgen Portfolio — Weekly Owner Digest (${weekKey})`,
    `Generated: ${generatedAt}`,
    `Portfolio totals this week: ${totalThisWeek} enquiries · £${totalBilledWeek.toLocaleString("en-GB")} billed`,
    "",
    "=== NEEDS ACTION ===",
    ...(needsAction.length
      ? needsAction
      : [
          "None — all hubs healthy, no overdue enquiries, and guide queues active.",
        ]),
    "",
    "=== HUB BREAKDOWN ===",
  ];

  for (const h of safeHubs) {
    const brand = h.brandName || h.tenantId || "Leadgen Hub";
    const weekCount = Number(h.enquiriesThisWeek) || 0;
    const totalCount = Number(h.enquiriesTotal) || 0;
    const organicWeek = Number(h.organicThisWeek) || 0;
    const paidWeek = Number(h.paidThisWeek) || 0;
    const billedWeek = Number(h.billedThisWeekGbp) || 0;
    const liveGuides = Number(h.liveGuidesCount) || 0;
    const queuedGuides = Number(h.scheduledGuidesCount) || 0;
    const nextPub = h.nextPublishAt
      ? `next: ${h.nextPublishAt}`
      : "queue empty";

    lines.push(`${brand}${h.domain ? ` (${h.domain})` : ""}`);
    lines.push(
      `  Enquiries: ${weekCount} this week (${organicWeek} organic · ${paidWeek} paid/Bing) | ${totalCount} total`,
    );
    lines.push(`  Weekly billed: £${billedWeek.toLocaleString("en-GB")}`);
    lines.push(
      `  Guides: ${liveGuides} live · ${queuedGuides} queued (${nextPub})`,
    );
    if (h.deskUrl) {
      lines.push(`  Lead Desk: ${h.deskUrl}`);
    }
    lines.push("");
  }

  return {
    subject,
    body: lines.join("\n").trimEnd(),
    needsActionCount: needsAction.length,
    totalThisWeek,
    totalBilledWeek,
    weekKey,
  };
}
