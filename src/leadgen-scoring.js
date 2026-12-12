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
      calculator_payload: calcResult.inputs,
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

  const entries = Object.entries(spec || {}).filter(
    ([, v]) => v !== undefined && v !== null && v !== "",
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
  const lines = [
    `New ${b2bOnly ? "B2B" : "UK"} enquiry received on ${brand}`,
    "",
    `Score: ${enquiry.lead_score}/100${emailTag}`,
    `Area: ${enquiry.location_slug} | Postcode: ${enquiry.postcode}`,
    `Ballpark: £${enquiry.estimate_low}–£${enquiry.estimate_high}${est.longSuffix}`,
    "",
    ...(b2bOnly || enquiry.company_name
      ? [`Company: ${enquiry.company_name || "—"}`]
      : []),
    `Contact: ${enquiry.contact_name}`,
    `Email: ${enquiry.email}`,
    `Phone: ${enquiry.phone}`,
    `Timeframe: ${enquiry.timeframe}`,
    "",
    ...formatScopeLines(calculatorType, spec, { forPartner: false }),
    enquiry.notes ? `Notes: ${enquiry.notes}` : "Notes: none",
    "",
    `GDPR consent logged: ${enquiry.consent_text}`,
    deskUrl ? `Open Lead Desk: ${deskUrl}` : "",
  ].filter((l) => l !== undefined);

  return { subject, body: lines.join("\n") };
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
    `Postcode: ${enquiry.postcode} (Area: ${enquiry.location_slug})`,
    `Target start: ${enquiry.timeframe}`,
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
