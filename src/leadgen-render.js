// src/leadgen-render.js
// Pure server-side HTML renderer for every vertical: "leadgen" page:
// home, calculator, areas index, distinct town/county page, guides index,
// authority guide, privacy, terms, and Lead Desk (noindex).

import {
  ADDON_MONTHLY_GBP,
  calculateSolarBatteryEstimate,
} from "./leadgen-calculator.js";
import {
  SOLAR_BATTERY_OPTIONS,
  SOLAR_BATTERY_SIZES,
  SOLAR_DEFAULTS,
  SOLAR_PROPERTY_TYPES,
  SOLAR_ROOF_ASPECTS,
  SOLAR_SYSTEM_OPTIONS,
  SOLAR_SYSTEM_SIZES,
  formatSolarBatteryResult,
} from "../leadgen-chassis/solar-battery.js";
import { getLiveGuides, getScheduledGuides } from "./leadgen-config.js";

function sortLiveGuidesNewestFirst(liveGuides) {
  return liveGuides
    .map((g, idx) => ({
      g,
      idx,
      ts: Date.parse(String(g.publishAt || g.updatedAt || "")) || 0,
    }))
    .sort((a, b) => b.ts - a.ts || a.idx - b.idx)
    .map((x) => x.g);
}

function esc(value) {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function safeJsonLd(obj) {
  return JSON.stringify(obj).replace(/</g, "\\u003c");
}

function joinPrefix(basePath, rel) {
  const cleanBase = String(basePath || "").replace(/\/+$/, "");
  const cleanRel = String(rel || "/").startsWith("/")
    ? String(rel || "/")
    : `/${rel}`;
  return `${cleanBase}${cleanRel}`;
}

function renderBreadcrumbs(items, { basePath, origin }) {
  const visible = items
    .map((item, idx) => {
      const isLast = idx === items.length - 1;
      if (isLast) return `<li aria-current="page">${esc(item.label)}</li>`;
      return `<li><a href="${esc(joinPrefix(basePath, item.path))}">${esc(item.label)}</a></li>`;
    })
    .join("");

  const schema = {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: items.map((item, idx) => ({
      "@type": "ListItem",
      position: idx + 1,
      name: item.label,
      item: `${origin}${item.path}`,
    })),
  };

  return {
    html: `<nav class="lg-crumbs" aria-label="Breadcrumb"><ol>${visible}</ol></nav>`,
    schema,
  };
}

function renderFaqSection(faqs, heading = "Frequently asked questions") {
  if (!Array.isArray(faqs) || !faqs.length) return { html: "", schema: null };
  const itemsHtml = faqs
    .map(
      (f, idx) => `
      <details class="lg-faq-item"${idx === 0 ? " open" : ""}>
        <summary>${esc(f.q)}</summary>
        <p>${esc(f.a)}</p>
      </details>`,
    )
    .join("");

  const schema = {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    mainEntity: faqs.map((f) => ({
      "@type": "Question",
      name: f.q,
      acceptedAnswer: { "@type": "Answer", text: f.a },
    })),
  };

  return {
    html: `
      <section class="lg-section" aria-labelledby="faq-heading">
        <div class="lg-container">
          <h2 id="faq-heading">${esc(heading)}</h2>
          <div class="lg-faq-list">${itemsHtml}</div>
        </div>
      </section>`,
    schema,
  };
}

function getSiteUi(site = {}) {
  const ui = site.ui || {};
  const b2b = site.b2bOnly !== false;
  const serviceLabel =
    site.serviceLabel || (b2b ? "Commercial office cleaning" : "Project");
  const serviceName = site.serviceName || `${serviceLabel} Quote Comparison`;
  const specialistLabel =
    site.specialistLabel ||
    (b2b
      ? "vetted local commercial contractors"
      : "vetted local UK specialists");
  return {
    faviconBg: ui.faviconBg || "#0f2744",
    navCtaLabel:
      ui.navCtaLabel || (b2b ? "Get 3 B2B Quotes" : "Get 3 Local Quotes"),
    areasNavLabel: ui.areasNavLabel || "UK Areas",
    footerCalcLabel: ui.footerCalcLabel || `${serviceLabel} Cost Calculator`,
    footerAreasLabel:
      ui.footerAreasLabel || (b2b ? "UK Business Hubs" : "UK Coverage Areas"),
    footerGuidesLabel: ui.footerGuidesLabel || "Cost & Planning Guides",
    calculatorEyebrow:
      ui.calculatorEyebrow ||
      (b2b ? "Commercial B2B Cost Estimator" : "UK Project Cost Estimator"),
    calculatorTitleSuffix: ui.calculatorTitleSuffix || "Cost Calculator",
    areasHeading: ui.areasHeading || `UK ${serviceLabel} Areas`,
    areasDek:
      ui.areasDek ||
      "Select your UK region and town for local benchmarks, area notes, and vetted specialist quotes.",
    regionHeadingPrefix: ui.regionHeadingPrefix || `${serviceLabel} in`,
    serviceLabel,
    serviceName,
    serviceType: ui.serviceType || `${serviceLabel} Quote Comparison`,
    guideCategoryDefault:
      ui.guideCategoryDefault || (b2b ? "B2B Guide" : "UK Guide"),
    homeFaqTitle: ui.homeFaqTitle || `${serviceLabel} FAQs`,
    homeHowItWorks:
      Array.isArray(ui.homeHowItWorks) && ui.homeHowItWorks.length === 3
        ? ui.homeHowItWorks
        : b2b
          ? [
              {
                title: "Benchmark your monthly cost first",
                body: "Use our UK commercial calculator to see realistic monthly and annual contract ranges before you speak to anyone.",
              },
              {
                title: "Share your office spec once",
                body: "Confirm your postcode, cleaning frequency, washroom count, and any TUPE or out-of-hours access requirements in under two minutes.",
              },
              {
                title: "Compare up to 3 vetted local contractors",
                body: "With your explicit GDPR consent, we match your brief to up to 3 commercial cleaning specialists covering your business park — zero domestic agencies, zero obligation.",
              },
            ]
          : [
              {
                title: "Check rules & realistic UK costs first",
                body: `Use our free ${serviceLabel.toLowerCase()} calculator to see realistic installed cost ranges before you speak to anyone.`,
              },
              {
                title: "Share your property details once",
                body: "Confirm your postcode, property setup, and preferred timeframe in under two minutes — no repeated phone calls.",
              },
              {
                title: `Compare up to 3 ${specialistLabel}`,
                body: `With your explicit GDPR consent, we match your brief to up to 3 ${specialistLabel} covering your county — free, no obligation.`,
              },
            ],
    homeAreasHeading:
      ui.homeAreasHeading ||
      (b2b
        ? "Live UK business hubs — South East England"
        : "Live UK coverage areas — Wave 1"),
    homeAreasDek:
      ui.homeAreasDek ||
      (b2b
        ? "Wave 1 covers 10 distinct South East commercial centres with local hourly benchmarks, named business parks, and vetted B2B contractors. More UK regions join next on the same platform."
        : "Wave 1 covers 10 distinct rural and regional counties with local cost benchmarks, soil/area notes, and vetted specialists. More UK regions join next on the same platform."),
    homeAreasCta: ui.homeAreasCta || "Explore live region hub →",
    homeGuidesHeading:
      ui.homeGuidesHeading ||
      (b2b
        ? "Office manager pricing & compliance guides"
        : `${serviceLabel} pricing & compliance guides`),
    homeGuidesDek:
      ui.homeGuidesDek ||
      (b2b
        ? "Practical UK guidance on 2026/27 contract rates, TUPE transfers, COSHH compliance, and hybrid cleaning schedules."
        : `Practical UK homeowner guidance on 2026/27 ${serviceLabel.toLowerCase()} costs, compliance rules, and installer checklists.`),
    guidesIndexHeading:
      ui.guidesIndexHeading || `${serviceLabel} Guides & UK Benchmarks`,
    guidesIndexDek:
      ui.guidesIndexDek ||
      (b2b
        ? "Straightforward B2B guidance for office and facilities managers in South East England — pricing breakdowns, TUPE transfers, COSHH compliance, and tender specs."
        : `Straightforward UK guidance for ${serviceLabel.toLowerCase()} — realistic 2026/27 pricing breakdowns, compliance rules, and survey checklists.`),
    guidesIndexTitle:
      ui.guidesIndexTitle ||
      `${serviceLabel} Guides & Cost Benchmarks | ${site.brandName || "UK Hub"}`,
    guidesIndexMetaDescription:
      ui.guidesIndexMetaDescription ||
      `Practical UK guides to ${serviceLabel.toLowerCase()} costs, compliance rules, and installer quotes.`,
    guideCtaHeading:
      ui.guideCtaHeading ||
      (b2b
        ? "Benchmark your own office cleaning contract"
        : `Check your ${serviceLabel.toLowerCase()} cost range`),
    guideCtaDek:
      ui.guideCtaDek ||
      `Get an instant UK guide estimate and compare up to 3 ${specialistLabel}.`,
    guideCtaButton: ui.guideCtaButton || "Open Cost Calculator →",
    moreGuidesHeading:
      ui.moreGuidesHeading || `More ${serviceLabel.toLowerCase()} guides`,
    localHubsHeading: ui.localHubsHeading || "Local UK pricing hubs",
    deskDek:
      ui.deskDek ||
      (b2b
        ? "Review scored B2B enquiries, manage local commercial partners per town, forward leads in one click, and track billing."
        : "Review scored homeowner enquiries, manage local specialist partners per county, forward leads in one click, and track billing."),
  };
}

function formatPriceBadge(pricing = {}) {
  if (pricing.hourlyLow != null && pricing.hourlyHigh != null) {
    return `£${pricing.hourlyLow}–£${pricing.hourlyHigh}/hr`;
  }
  const low = pricing.projectLow ?? pricing.low;
  const high = pricing.projectHigh ?? pricing.high;
  if (low != null && high != null) {
    return `£${Number(low).toLocaleString("en-GB")}–£${Number(high).toLocaleString("en-GB")}`;
  }
  return "";
}

function getLocalHighlights(loc = {}) {
  return loc.localHighlights || loc.businessParks || loc.localAreas || [];
}

function buildAreaOptions({ locations, regions, activeSlug, pricing }) {
  const liveRegions = (regions || []).filter((r) => r?.status === "live");
  const getLow = (loc) =>
    loc.pricing?.hourlyLow ??
    loc.pricing?.projectLow ??
    loc.pricing?.low ??
    pricing.hourlyLow ??
    pricing.projectLow ??
    pricing.low ??
    20;
  const getHigh = (loc) =>
    loc.pricing?.hourlyHigh ??
    loc.pricing?.projectHigh ??
    loc.pricing?.high ??
    pricing.hourlyHigh ??
    pricing.projectHigh ??
    pricing.high ??
    26;

  if (liveRegions.length > 0) {
    return liveRegions
      .map((reg) => {
        const regLocs = (locations || []).filter(
          (l) =>
            String(l.region || "").toLowerCase() === reg.slug.toLowerCase(),
        );
        if (!regLocs.length) return "";
        const opts = regLocs
          .map(
            (loc) =>
              `<option value="${esc(loc.slug)}"${loc.slug === activeSlug ? " selected" : ""} data-low="${esc(getLow(loc))}" data-high="${esc(getHigh(loc))}">${esc(loc.name)}</option>`,
          )
          .join("");
        return `<optgroup label="${esc(reg.name)}">${opts}</optgroup>`;
      })
      .join("");
  }

  return (locations || [])
    .map(
      (loc) =>
        `<option value="${esc(loc.slug)}"${loc.slug === activeSlug ? " selected" : ""} data-low="${esc(getLow(loc))}" data-high="${esc(getHigh(loc))}">${esc(loc.name)}</option>`,
    )
    .join("");
}

function renderOfficeCleaningInputs({
  ui,
  activeAreaName,
  pricing,
  fallbackPricing,
  region,
  activeSlug,
  areaOptions,
}) {
  const addonChecks = Object.entries(ADDON_MONTHLY_GBP)
    .map(
      ([key, info]) => `
        <label class="lg-check-chip">
          <input type="checkbox" name="addons" value="${esc(key)}" />
          <span>${esc(info.label)}</span>
        </label>`,
    )
    .join("");

  return `
          <div class="lg-eyebrow">${esc(ui.calculatorEyebrow)}</div>
          <h2 class="lg-calc-title">${esc(activeAreaName)} ${esc(ui.calculatorTitleSuffix)}</h2>
          <p class="lg-muted">Instant monthly ballpark based on ${esc(activeAreaName)} commercial contract rates (£${esc(pricing.hourlyLow)}–£${esc(pricing.hourlyHigh)}/cleaner-hour). Strictly commercial premises only.</p>

          <div class="lg-field-grid">
            <div class="lg-field">
              <label for="lg-premises">Premises type</label>
              <select id="lg-premises" name="premisesType">
                <option value="office" selected>Commercial office</option>
                <option value="coworking">Serviced / co-working space</option>
                <option value="clinic">Medical / dental clinic</option>
                <option value="warehouse-office">Warehouse + office block</option>
                <option value="showroom">Commercial showroom / studio</option>
                <option value="domestic">Domestic home / flat (not covered)</option>
              </select>
            </div>

            <div class="lg-field">
              <label for="lg-area">UK business hub</label>
              <select id="lg-area" name="locationSlug">
                <option value="${esc(region?.slug || "uk")}"${!activeSlug ? " selected" : ""} data-low="${esc(fallbackPricing.hourlyLow ?? 20)}" data-high="${esc(fallbackPricing.hourlyHigh ?? 26)}">${region ? `Other ${esc(region.name)} location` : "Other UK commercial location"}</option>
                ${areaOptions}
              </select>
            </div>

            <div class="lg-field lg-field-span">
              <span class="lg-label" id="lg-size-mode-label">Measure office by</span>
              <div class="lg-seg-toggle" role="group" aria-labelledby="lg-size-mode-label">
                <button type="button" class="lg-seg-btn is-active" data-size-toggle="desks" aria-pressed="true">By desks</button>
                <button type="button" class="lg-seg-btn" data-size-toggle="sqft" aria-pressed="false">By sq ft</button>
              </div>
              <input id="lg-size-mode" name="sizeMode" type="hidden" value="desks" />
            </div>

            <div class="lg-field lg-field-span" data-size-panel="desks">
              <label for="lg-desks">Approx. number of desks / staff</label>
              <div class="lg-preset-row" role="group" aria-label="Quick desk presets">
                <button type="button" class="lg-preset-btn" data-desk-preset="10" aria-pressed="false">10 desks</button>
                <button type="button" class="lg-preset-btn is-active" data-desk-preset="25" aria-pressed="true">25 desks</button>
                <button type="button" class="lg-preset-btn" data-desk-preset="50" aria-pressed="false">50 desks</button>
                <button type="button" class="lg-preset-btn" data-desk-preset="100" aria-pressed="false">100 desks</button>
              </div>
              <input id="lg-desks" name="desks" type="number" min="4" max="1500" step="1" value="25" inputmode="numeric" />
            </div>

            <div class="lg-field lg-field-span" data-size-panel="sqft" hidden>
              <label for="lg-sqft">Approx. floor area (sq ft)</label>
              <input id="lg-sqft" name="sqFt" type="number" min="400" max="150000" step="100" value="2500" inputmode="numeric" />
            </div>

            <div class="lg-field">
              <label for="lg-visits">Cleaning visits per week</label>
              <select id="lg-visits" name="visitsPerWeek">
                <option value="1">1× per week (light / studio)</option>
                <option value="2">2× per week (hybrid small office)</option>
                <option value="3">3× per week (Mon / Wed / Fri hybrid)</option>
                <option value="5" selected>5× per week (Mon–Fri daily)</option>
                <option value="6">6× per week</option>
                <option value="7">7× per week (daily incl. weekends)</option>
              </select>
            </div>

            <div class="lg-field">
              <label for="lg-washrooms">Washrooms / WC cubicles</label>
              <input id="lg-washrooms" name="washrooms" type="number" min="0" max="40" value="2" inputmode="numeric" />
            </div>

            <div class="lg-field">
              <label for="lg-kitchens">Kitchens / tea points</label>
              <input id="lg-kitchens" name="kitchens" type="number" min="0" max="20" value="1" inputmode="numeric" />
            </div>
          </div>

          <div class="lg-field">
            <label class="lg-check-inline">
              <input type="checkbox" id="lg-ooh" name="outOfHours" checked />
              <span>Out-of-hours cleaning (early morning / evening key-holding)</span>
            </label>
          </div>

          <fieldset class="lg-addons">
            <legend>Optional contract add-ons</legend>
            <div class="lg-chip-grid">${addonChecks}</div>
          </fieldset>`;
}

function renderOfficeCleaningResult({ pricing }) {
  return `
          <div class="lg-result-live" data-lg-result>
            <div class="lg-eyebrow">Estimated Monthly Contract</div>
            <div class="lg-price-band" data-lg-monthly>£780 – £1,180<span>/month + VAT</span></div>
            <dl class="lg-stat-row">
              <div><dt>Est. annual contract</dt><dd data-lg-annual>£9,360 – £14,160</dd></div>
              <div><dt>Cleaner hours / visit</dt><dd data-lg-hours>2.0 – 2.5 hrs</dd></div>
              <div><dt>Local hourly benchmark</dt><dd data-lg-hourly>£${esc(pricing.hourlyLow)} – £${esc(pricing.hourlyHigh)}/hr</dd></div>
            </dl>
            <p class="lg-small lg-muted">Guide range only. Exact quotes depend on site walk-through, floor finishes, TUPE obligations, and security access.</p>
          </div>

          <div class="lg-blocked-notice" data-lg-blocked hidden role="alert">
            <h3>Commercial premises only</h3>
            <p>We only match B2B office and commercial workspace contracts. We do not quote for domestic house cleaning or residential end-of-tenancy cleans.</p>
          </div>`;
}

function renderProjectEstimateInputs({
  ui,
  activeAreaName,
  pricing,
  fallbackPricing,
  region,
  activeSlug,
  areaOptions,
}) {
  const low = pricing.projectLow ?? pricing.low ?? 4500;
  const high = pricing.projectHigh ?? pricing.high ?? 9500;
  const fbLow = fallbackPricing.projectLow ?? fallbackPricing.low ?? low;
  const fbHigh = fallbackPricing.projectHigh ?? fallbackPricing.high ?? high;
  return `
          <div class="lg-eyebrow">${esc(ui.calculatorEyebrow)}</div>
          <h2 class="lg-calc-title">${esc(activeAreaName)} ${esc(ui.calculatorTitleSuffix)}</h2>
          <p class="lg-muted">Instant project guide range based on ${esc(activeAreaName)} installer benchmarks (£${esc(Number(low).toLocaleString("en-GB"))}–£${esc(Number(high).toLocaleString("en-GB"))} typical).</p>

          <div class="lg-field-grid">
            <div class="lg-field">
              <label for="lg-area">UK area</label>
              <select id="lg-area" name="locationSlug">
                <option value="${esc(region?.slug || "uk")}"${!activeSlug ? " selected" : ""} data-low="${esc(fbLow)}" data-high="${esc(fbHigh)}">${region ? `Other ${esc(region.name)} location` : "Other UK location"}</option>
                ${areaOptions}
              </select>
            </div>
            <div class="lg-field">
              <label for="lg-property-size">Property / installation size</label>
              <select id="lg-property-size" name="propertySize">
                <option value="small">Compact / 1–2 bed</option>
                <option value="medium" selected>Standard / 3–4 bed</option>
                <option value="large">Large / 5+ bed or multi-unit</option>
              </select>
            </div>
            <div class="lg-field">
              <label for="lg-project-scope">Project scope</label>
              <select id="lg-project-scope" name="projectScope">
                <option value="survey-only">Compliance / condition survey first</option>
                <option value="standard" selected>Standard replacement / installation</option>
                <option value="full-upgrade">Full upgrade incl. groundwork &amp; sign-off</option>
              </select>
            </div>
          </div>`;
}

function renderProjectEstimateResult({ pricing }) {
  const low = Number(pricing.projectLow ?? pricing.low ?? 4500);
  const high = Number(pricing.projectHigh ?? pricing.high ?? 9500);
  return `
          <div class="lg-result-live" data-lg-result>
            <div class="lg-eyebrow">Estimated Project Cost</div>
            <div class="lg-price-band" data-lg-project-price>£${esc(low.toLocaleString("en-GB"))} – £${esc(high.toLocaleString("en-GB"))}<span> guide range</span></div>
            <p class="lg-small lg-muted">Guide range only. Exact quotes depend on site survey, ground conditions, access, and regulatory sign-off.</p>
          </div>`;
}

function renderSepticGbrInputs({
  location,
  region,
  areaOptions,
  site,
  fallbackPricing,
}) {
  const activeSlug = location?.slug || "";
  const fbLow = Number(
    fallbackPricing?.projectLow ?? fallbackPricing?.low ?? 9500,
  );
  const fbHigh = Number(
    fallbackPricing?.projectHigh ?? fallbackPricing?.high ?? 17500,
  );
  return `
          <div class="lg-calc-inputs">
            <div class="lg-field">
              <label for="lg-discharge">Where does your current tank discharge?</label>
              <select id="lg-discharge" name="dischargeType">
                <option value="watercourse" selected>Ditch, stream, river or watercourse</option>
                <option value="drainage-field">Verified BS 6297 drainage field (perforated pipe trenches)</option>
                <option value="soakaway-pit">Older soakaway pit / brick chamber (non-compliant)</option>
                <option value="cesspool">Sealed cesspool (no outlet, emptied regularly)</option>
                <option value="unknown">Not sure — need a survey to check</option>
              </select>
            </div>

            <div class="lg-field">
              <label for="lg-bedrooms">Property bedrooms (sets BS EN 12566-3 PE size)</label>
              <div class="lg-presets" role="group" aria-label="Quick bedroom presets">
                <button type="button" class="lg-preset-pill" data-bedroom-preset="2" aria-pressed="false">2 beds</button>
                <button type="button" class="lg-preset-pill" data-bedroom-preset="3" aria-pressed="false">3 beds</button>
                <button type="button" class="lg-preset-pill is-active" data-bedroom-preset="4" aria-pressed="true">4 beds</button>
                <button type="button" class="lg-preset-pill" data-bedroom-preset="6" aria-pressed="false">6 beds</button>
              </div>
              <input id="lg-bedrooms" name="bedrooms" type="number" min="1" max="12" step="1" value="4" />
            </div>

            <div class="lg-field-row">
              <div class="lg-field">
                <label for="lg-tank-age">Approximate tank age</label>
                <select id="lg-tank-age" name="tankAge">
                  <option value="pre-2000" selected>Pre-2000 (brick / older GRP)</option>
                  <option value="2000-2015">2000 – 2015</option>
                  <option value="post-2015">After 2015</option>
                  <option value="unknown">Not sure / buying property</option>
                </select>
              </div>
              <div class="lg-field">
                <label for="lg-ground-type">Local soil &amp; ground type</label>
                <select id="lg-ground-type" name="groundType">
                  <option value="unknown" selected>Not sure</option>
                  <option value="permeable">Chalk, sand or gravel (free-draining)</option>
                  <option value="clay">Heavy clay / high water table</option>
                </select>
              </div>
            </div>

            <div class="lg-field-row">
              <div class="lg-field">
                <label for="lg-septic-scope">Work you are pricing</label>
                <select id="lg-septic-scope" name="projectScope">
                  <option value="full-stp-upgrade" selected>Full sewage treatment plant upgrade</option>
                  <option value="drainage-field">New BS 6297 drainage field / soakaway</option>
                  <option value="survey-inspection">Homebuyer / GBR compliance survey</option>
                </select>
              </div>
              <div class="lg-field">
                <label for="lg-area">${esc(site.ui?.areaSelectLabel || "County / area")}</label>
                <select id="lg-area" name="locationSlug">
                  <option value="${esc(region?.slug || "uk")}"${!activeSlug ? " selected" : ""} data-low="${esc(fbLow)}" data-high="${esc(fbHigh)}">${region ? `Other ${esc(region.name)} location` : "Other UK location"}</option>
                  ${areaOptions}
                </select>
              </div>
            </div>
          </div>`;
}

function renderSepticGbrResult({ pricing }) {
  const low = Number(pricing.projectLow ?? pricing.low) || 9500;
  const high = Number(pricing.projectHigh ?? pricing.high) || 17500;
  return `
          <div class="lg-calc-result" data-lg-result>
            <div class="lg-gbr-verdict is-action" data-gbr-verdict>
              <div class="lg-gbr-verdict-title" data-gbr-title>Upgrade required in England under Environment Agency General Binding Rules (2020)</div>
              <p class="lg-gbr-verdict-body" data-gbr-body>In England, septic tanks can no longer discharge directly to a ditch, stream, or watercourse — upgrade to a BS EN 12566-3 sewage treatment plant or compliant drainage field. Properties in Wales (NRW) or Scotland (SEPA) follow separate registration/permit rules.</p>
            </div>
            <div class="lg-result-label">Estimated UK installed cost range</div>
            <div class="lg-result-price" data-lg-septic-price>£${low.toLocaleString("en-GB")} – £${high.toLocaleString("en-GB")}<span> guide range (installed)</span></div>
            <div class="lg-result-meta">
              <div><strong>Recommended sizing</strong><span data-lg-septic-pe>6-person (PE) BS EN 12566-3 sizing</span></div>
              <div><strong>Includes typical</strong><span>Tank, excavation, electrical &amp; commissioning</span></div>
            </div>
          </div>`;
}

function renderRoofStylePicker() {
  const styles = [
    {
      value: "lean-to",
      label: "Lean-To",
      svg: `<svg viewBox="0 0 64 40" width="44" height="28" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M10 34V10l44 10v14H10Z"/><path d="M10 20h44M24 13v21M39 17v17"/></svg>`,
    },
    {
      value: "edwardian",
      label: "Edwardian",
      svg: `<svg viewBox="0 0 64 40" width="44" height="28" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M8 20 20 9h24l12 11v14H8V20Z"/><path d="M8 20h48M20 9l-2 11M44 9l2 11M32 20v14"/></svg>`,
    },
    {
      value: "victorian",
      label: "Victorian",
      svg: `<svg viewBox="0 0 64 40" width="44" height="28" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M10 20 32 8l22 12v14H10V20Z"/><path d="M10 20l11 4h22l11-4M32 8v16M21 24v10M43 24v10"/></svg>`,
    },
    {
      value: "gable",
      label: "Gable-End",
      svg: `<svg viewBox="0 0 64 40" width="44" height="28" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M10 20 32 7l22 13v14H10V20Z"/><path d="M10 20h44M32 7v27M21 20v14M43 20v14"/></svg>`,
    },
    {
      value: "p-shape",
      label: "P-Shape",
      svg: `<svg viewBox="0 0 64 40" width="44" height="28" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M6 21 16 12h20l8 7 14 2v13H6V21Z"/><path d="M6 21h38M36 12l2 22M44 19v15M20 21v13"/></svg>`,
    },
  ];
  return `
            <div class="lg-roof-style-grid" role="group" aria-label="Choose conservatory roof style">
              ${styles
                .map(
                  (s) => `
              <button type="button" class="lg-roof-style-btn${s.value === "edwardian" ? " is-active" : ""}" data-roof-style-btn="${s.value}" aria-pressed="${s.value === "edwardian" ? "true" : "false"}">
                ${s.svg}
                <span>${esc(s.label)}</span>
              </button>`,
                )
                .join("")}
            </div>`;
}

function renderConservatoryRoofInputs({
  location,
  region,
  areaOptions,
  site,
  ui,
  activeAreaName,
  fallbackPricing,
}) {
  const activeSlug = location?.slug || "";
  const fbLow = fallbackPricing?.projectLow ?? fallbackPricing?.low ?? 6200;
  const fbHigh = fallbackPricing?.projectHigh ?? fallbackPricing?.high ?? 9600;
  return `
          <div class="lg-eyebrow">${esc(ui.calculatorEyebrow)}</div>
          <h2 class="lg-calc-title">${esc(activeAreaName)} ${esc(ui.calculatorTitleSuffix)}</h2>
          <div class="lg-calc-inputs">
            ${renderRoofStylePicker()}
            <div class="lg-field-row">
              <div class="lg-field">
                <label for="lg-roof-style">Conservatory style</label>
                <select id="lg-roof-style" name="conservatoryStyle">
                  <option value="edwardian" selected>Edwardian / Georgian (rectangular)</option>
                  <option value="lean-to">Lean-To / Mediterranean (single slope)</option>
                  <option value="victorian">Victorian (faceted bay front)</option>
                  <option value="gable">Gable-End (vaulted apex)</option>
                  <option value="p-shape">P-Shape or T-Shape (large combination)</option>
                </select>
              </div>
              <div class="lg-field">
                <label for="lg-current-roof">Current roof material</label>
                <select id="lg-current-roof" name="currentRoof">
                  <option value="polycarbonate" selected>Polycarbonate sheets (1990s–2010s)</option>
                  <option value="older-glass">Older double-glazed glass roof</option>
                  <option value="leaking-damaged">Leaking, slipped, or failing roof</option>
                  <option value="unknown">Not sure</option>
                </select>
              </div>
            </div>

            <div class="lg-field">
              <label for="lg-roof-size">Approximate floor footprint (m²)</label>
              <div class="lg-presets" role="group" aria-label="Quick conservatory size presets">
                <button type="button" class="lg-preset-pill" data-roof-size-preset="9" aria-pressed="false">3m × 3m (9m²)</button>
                <button type="button" class="lg-preset-pill is-active" data-roof-size-preset="12" aria-pressed="true">4m × 3m (12m²)</button>
                <button type="button" class="lg-preset-pill" data-roof-size-preset="16" aria-pressed="false">4m × 4m (16m²)</button>
                <button type="button" class="lg-preset-pill" data-roof-size-preset="20" aria-pressed="false">5m × 4m (20m²)</button>
              </div>
              <input id="lg-roof-size" name="footprintSqm" type="number" min="6" max="45" step="1" value="12" />
            </div>

            <div class="lg-field-row">
              <div class="lg-field">
                <label for="lg-roof-type">Replacement roof type</label>
                <select id="lg-roof-type" name="roofType">
                  <option value="tiled-warm" selected>Lightweight tiled warm roof (solid)</option>
                  <option value="tiled-velux">Lightweight tiled roof + Velux windows</option>
                  <option value="hybrid-solid">Hybrid solid roof with glazing panels</option>
                  <option value="thermal-glass">Solar-control thermal glass roof</option>
                </select>
              </div>
              <div class="lg-field">
                <label for="lg-frame-finish">Existing frames &amp; internal finish</label>
                <select id="lg-frame-finish" name="frameFinish">
                  <option value="plastered-standard" selected>Keep existing frames + plastered ceiling &amp; LEDs</option>
                  <option value="frame-upgrade">Reinforce / upgrade frames + plastered ceiling</option>
                  <option value="shell-only">Roof replacement only (no internal plastering)</option>
                </select>
              </div>
            </div>

            <div class="lg-field">
              <label for="lg-area">${esc(site.ui?.areaSelectLabel || "County / area")}</label>
              <select id="lg-area" name="locationSlug">
                <option value="${esc(region?.slug || "uk")}"${!activeSlug ? " selected" : ""} data-low="${esc(fbLow)}" data-high="${esc(fbHigh)}">${region ? `Other ${esc(region.name)} location` : "Other UK location"}</option>
                ${areaOptions}
              </select>
            </div>
          </div>`;
}

function renderConservatoryRoofResult({ pricing }) {
  const low = Number(pricing.projectLow ?? pricing.low) || 6200;
  const high = Number(pricing.projectHigh ?? pricing.high) || 9600;
  return `
          <div class="lg-calc-result" data-lg-result>
            <div class="lg-gbr-verdict is-check" data-roof-verdict>
              <div class="lg-gbr-verdict-title" data-roof-title>Building Regulations sign-off required in England &amp; Wales (usually handled by installer)</div>
              <p class="lg-gbr-verdict-body" data-roof-body>Switching from polycarbonate or glass to a solid or hybrid warm roof changes structural load and thermal performance, so Building Control sign-off (LABC, Assent, or local council) is required in England &amp; Wales. Reputable installers include this and inspect existing window frames for load capacity on survey. Properties in Scotland require a separate Building Warrant.</p>
            </div>
            <div class="lg-result-label">Estimated UK installed cost range</div>
            <div class="lg-result-price" data-lg-roof-price>£${low.toLocaleString("en-GB")} – £${high.toLocaleString("en-GB")}<span> guide range (installed)</span></div>
            <div class="lg-result-meta">
              <div><strong>Target U-value</strong><span data-lg-roof-uvalue>0.15–0.18 W/m²K (warm solid roof)</span></div>
              <div><strong>Typical install</strong><span data-lg-roof-days>3–5 days (inc. Building Control sign-off)</span></div>
            </div>
          </div>`;
}

function renderSolarBatteryInputs({ ui, areaOptions, activeAreaName }) {
  const choices = (name, label, values, options, hint) => `
    <fieldset class="lg-choice-fieldset lg-solar-choices" aria-describedby="lg-${name}-hint">
      <legend class="lg-label">${label}</legend>
      <p class="lg-small lg-muted lg-solar-choice-hint" id="lg-${name}-hint">${hint}</p>
      <div class="lg-radio-row">
        ${values.map((value) => `<label class="lg-radio-chip"><input type="radio" name="${name}" value="${value}"${value === SOLAR_DEFAULTS[name] ? " checked" : ""} /><span>${esc(options[value].title)}<small>${esc(options[value].detail)}</small></span></label>`).join("")}
      </div>
    </fieldset>`;
  const select = (name, label, options) => `
    <div class="lg-field">
      <label for="lg-${name}">${label}</label>
      <select id="lg-${name}" name="${name}">
        ${Object.entries(options)
          .map(
            ([value, option]) =>
              `<option value="${value}"${value === SOLAR_DEFAULTS[name] ? " selected" : ""}>${esc(option.label)}</option>`,
          )
          .join("")}
      </select>
    </div>`;

  return `
    <div class="lg-eyebrow">${esc(ui.calculatorEyebrow)}</div>
    <h2 class="lg-calc-title">${esc(activeAreaName)} ${esc(ui.calculatorTitleSuffix)}</h2>
    <p class="lg-small lg-muted">Pick what sounds closest to your home — your estimate updates automatically.</p>
    ${choices("systemSizeKw", "Solar panel size", SOLAR_SYSTEM_SIZES, SOLAR_SYSTEM_OPTIONS, "More panels can generate more electricity. These home sizes are a starting point.")}
    ${choices("batteryKwh", "Battery size (optional)", SOLAR_BATTERY_SIZES, SOLAR_BATTERY_OPTIONS, "A battery stores spare solar electricity to use later, for example after dark.")}
    <div class="lg-field-grid">
      ${select("roofAspect", "Roof direction", SOLAR_ROOF_ASPECTS)}
      ${select("propertyType", "Property type", SOLAR_PROPERTY_TYPES)}
    </div>
    <div class="lg-field">
      <label for="lg-area">Nearest town</label>
      <select id="lg-area" name="locationSlug">${areaOptions}</select>
    </div>
    <label class="lg-radio-chip">
      <input type="checkbox" name="evCharger" />
      <span>Include an electric car charger (optional)</span>
    </label>`;
}

function getDefaultSolarResult(pricing) {
  return formatSolarBatteryResult(
    calculateSolarBatteryEstimate(SOLAR_DEFAULTS, pricing),
  );
}

function renderSolarBatteryResult({ pricing }) {
  const result = getDefaultSolarResult(pricing);
  const value = (key) =>
    `<span data-solar-result="${key}">${esc(result[key])}</span>`;
  return `
    <div class="lg-calc-result" data-lg-result aria-live="polite">
      <div class="lg-solar-result-header">
        <h3 class="lg-result-label">Estimated installation cost</h3>
        <span class="lg-solar-update-badge">Updates automatically</span>
      </div>
      <div class="lg-price-band" data-solar-result="price">${esc(result.price)}</div>
      <p class="lg-small lg-muted">${value("panels")} · 0% VAT on eligible home solar and batteries</p>
      <div class="lg-result-meta">
        <div><strong>Electricity generated</strong>${value("generation")}</div>
        <div><strong>Est. yearly savings</strong>${value("savings")}</div>
        <div><strong>Estimated payback</strong>${value("payback")}</div>
      </div>
      <p class="lg-small lg-muted">Savings include lower bills and possible payments for spare electricity sent to the grid.</p>
      <p class="lg-small lg-muted">Payback is how long those savings could take to cover the installation cost. This is a guide, not a quote, and excludes finance, maintenance and replacements.</p>
      <div class="lg-gbr-verdict is-check">
        <div class="lg-gbr-verdict-title">${value("headline")}</div>
        <p class="lg-gbr-verdict-body">${value("detail")}</p>
      </div>
    </div>`;
}

const CALCULATOR_RENDERERS = new Map([
  [
    "solar-battery",
    {
      renderInputs: renderSolarBatteryInputs,
      renderResult: renderSolarBatteryResult,
      notesLabel: "Anything you’d like the survey to check? (optional)",
      notesPlaceholder: "e.g. There’s a large tree that shades the roof",
      timeframeLabel: "When are you thinking about getting solar?",
    },
  ],
  [
    "office-cleaning",
    {
      renderInputs: renderOfficeCleaningInputs,
      renderResult: renderOfficeCleaningResult,
      postcodeLabel: "Office postcode",
      timeframeLabel: "When do you want cleaning to start?",
      notesLabel: "Access, TUPE or special requirements (optional)",
      notesPlaceholder:
        "e.g. Currently have 2 cleaners under TUPE, alarm code entry after 6pm, 3rd floor lift access",
      step3Label: "3. Company",
      emailLabel: "Work email",
      emailPlaceholder: "name@company.co.uk",
    },
  ],
  [
    "project-estimate",
    {
      renderInputs: renderProjectEstimateInputs,
      renderResult: renderProjectEstimateResult,
      postcodeLabel: "Property postcode",
      timeframeLabel: "When are you looking to carry out the work?",
      notesLabel: "Property details, access or survey notes (optional)",
      notesPlaceholder:
        "e.g. Rural detached property, side access width, existing system or roof dimensions",
      step3Label: "3. Details",
      emailLabel: "Email address",
      emailPlaceholder: "name@example.co.uk",
    },
  ],
  [
    "septic-gbr",
    {
      renderInputs: renderSepticGbrInputs,
      renderResult: renderSepticGbrResult,
      postcodeLabel: "Property postcode",
      timeframeLabel: "When do you need the upgrade or survey?",
      notesLabel: "Access, house-sale deadline or drainage notes (optional)",
      notesPlaceholder:
        "e.g. Selling in 8 weeks, narrow lane access for mini-digger, shared tank with neighbour",
      step3Label: "3. Details",
      emailLabel: "Email address",
      emailPlaceholder: "name@example.co.uk",
    },
  ],
  [
    "conservatory-roof",
    {
      renderInputs: renderConservatoryRoofInputs,
      renderResult: renderConservatoryRoofResult,
      postcodeLabel: "Property postcode",
      timeframeLabel: "When are you planning the roof replacement?",
      notesLabel:
        "Conservatory dimensions, roof colour or access notes (optional)",
      notesPlaceholder:
        "e.g. Approx 4m x 3m Victorian conservatory, anthracite grey tiles, want 2 Velux roof windows",
      step3Label: "3. Details",
      emailLabel: "Email address",
      emailPlaceholder: "name@example.co.uk",
    },
  ],
]);

export function registerCalculatorRenderer(calculatorType, renderer) {
  if (calculatorType && renderer) {
    CALCULATOR_RENDERERS.set(String(calculatorType), renderer);
  }
}

function renderCalculatorWidget({
  site,
  location,
  region = null,
  basePath,
  locations,
  regions = [],
  compact = false,
}) {
  const ui = getSiteUi(site);
  const b2bOnly = site.b2bOnly !== false;
  const calculatorType = site.calculatorType || "office-cleaning";
  const isSolar = calculatorType === "solar-battery";
  const renderer =
    CALCULATOR_RENDERERS.get(calculatorType) ||
    CALCULATOR_RENDERERS.get("project-estimate");
  const formLabels = site.ui?.booking || {};
  const activeLocation =
    location ||
    (site.defaultLocationSlug
      ? locations?.find((item) => item.slug === site.defaultLocationSlug)
      : null);

  const fallbackPricing = (region?.hourlyLow != null &&
  region?.hourlyHigh != null
    ? { hourlyLow: region.hourlyLow, hourlyHigh: region.hourlyHigh }
    : region?.projectLow != null && region?.projectHigh != null
      ? { projectLow: region.projectLow, projectHigh: region.projectHigh }
      : null) ||
    site.defaultPricing || { hourlyLow: 20, hourlyHigh: 26 };
  const pricing = activeLocation?.pricing || fallbackPricing;
  const activeSlug = activeLocation?.slug || "";
  const activeAreaName =
    activeLocation?.name ||
    region?.name ||
    site.countryName ||
    site.regionName ||
    "UK";
  const tenantId = site.tenantId || site.slug || "cleandeskuk";
  const specialistLabel =
    site.specialistLabel ||
    (b2bOnly
      ? "vetted local commercial office cleaning specialists"
      : "vetted local specialists");
  const consentText =
    site.gdprConsentText ||
    `I agree to my enquiry being shared with up to 3 ${specialistLabel} to provide quotes.`;

  const areaOptions = buildAreaOptions({
    locations,
    regions,
    activeSlug,
    pricing,
  });

  const defaultLocationSlug = activeSlug || region?.slug || "uk";

  const widgetConfig = {
    tenantId,
    calculatorType,
    b2bOnly,
    apiEndpoint: "/api/leadgen/enquiry",
    hourlyLow:
      Number(pricing.hourlyLow ?? pricing.projectLow ?? pricing.low) || 20,
    hourlyHigh:
      Number(pricing.hourlyHigh ?? pricing.projectHigh ?? pricing.high) || 26,
    defaultLocationSlug,
    consentText,
    ...(isSolar && formLabels.postcodePlaceholder
      ? { postcodePlaceholder: formLabels.postcodePlaceholder }
      : {}),
  };

  const inputsHtml = renderer.renderInputs({
    site,
    ui,
    activeAreaName,
    pricing,
    fallbackPricing,
    region,
    activeSlug,
    areaOptions,
  });
  const resultHtml = renderer.renderResult({ site, ui, pricing });

  const companyFieldHtml = b2bOnly
    ? `
              <div class="lg-field">
                <label for="lg-company">Company / organisation name <span aria-hidden="true">*</span></label>
                <input id="lg-company" name="companyName" type="text" autocomplete="organization" required />
              </div>`
    : "";

  const defaultSituations =
    calculatorType === "office-cleaning"
      ? [
          { value: "switching", label: "Switching current contractor" },
          { value: "moving", label: "Moving into a new office" },
          { value: "first-time", label: "First-time commercial cleaner" },
          { value: "renewal", label: "Budgeting for renewal" },
        ]
      : [
          { value: "replacing", label: "Replacing existing system" },
          { value: "property-sale", label: "Buying / selling a property" },
          { value: "new-upgrade", label: "Planning a new upgrade" },
          { value: "budgeting", label: "Early budgeting / research" },
        ];
  const situationOptions =
    Array.isArray(site.situationOptions) && site.situationOptions.length
      ? site.situationOptions
      : defaultSituations;
  const situationChipsHtml = situationOptions
    .map(
      (opt, idx) => `
                <label class="lg-radio-chip">
                  <input type="radio" name="situation" value="${esc(opt.value)}"${idx === 0 ? " checked" : ""} />
                  <span>${esc(opt.label)}</span>
                </label>`,
    )
    .join("");

  const vettingPoints =
    Array.isArray(site.vettingPoints) && site.vettingPoints.length
      ? site.vettingPoints
      : [
          "Public liability insurance checked",
          "Verified local regional teams",
          "Matched to up to 3 specialists max",
        ];
  const vettingTitle = esc(
    formLabels.vettingTitle || "How we vet local partners",
  );
  const vettingStripHtml = `
      <div class="lg-vetting-strip" aria-label="${vettingTitle}">
        <div class="lg-vetting-title">${vettingTitle}</div>
        <ul class="lg-vetting-list">
          ${vettingPoints
            .map((pt) => {
              const label =
                pt && typeof pt === "object"
                  ? pt.title && pt.body
                    ? `${pt.title}: ${pt.body}`
                    : pt.title || pt.body || ""
                  : pt;
              return `<li><span class="lg-vetting-tick" aria-hidden="true">✓</span> ${esc(label)}</li>`;
            })
            .join("")}
        </ul>
      </div>`;

  const enquiryHtml = `
          <form class="lg-quote-form"${formLabels.heading ? ' id="roof-survey"' : ""} data-lg-form novalidate>
            ${
              isSolar
                ? `
              <h3 class="lg-form-heading">${esc(formLabels.heading || "Book your free roof survey")}</h3>
              <p>Your Calculator choices above are already entered below.</p>
              <p class="lg-solar-summary"><strong>Selected setup:</strong> <span data-solar-result="summary">${esc(getDefaultSolarResult(pricing).summary)}</span></p>`
                : ""
            }
            <div class="lg-step-bar" aria-label="${esc(formLabels.progressLabel || "Quote request progress")}">
              <span class="is-active" data-step-dot="1">${isSolar ? "1. Postcode" : "1. Scope"}</span>
              <span data-step-dot="2">${isSolar ? "2. Timing &amp; notes" : "2. Timing"}</span>
              <span data-step-dot="3">${esc(isSolar ? "3. Your details" : renderer.step3Label || "3. Details")}</span>
            </div>

            <div class="lg-step" data-step="1">
              ${isSolar ? "" : `<h3 class="lg-form-heading">${esc(formLabels.heading || "Get up to 3 like-for-like local quotes")}</h3>`}
              <div class="lg-field">
                <label for="lg-postcode">${esc(renderer.postcodeLabel || "Postcode")} <span aria-hidden="true">*</span></label>
                <input id="lg-postcode" name="postcode" type="text" placeholder="${esc(formLabels.postcodePlaceholder || "e.g. RG1 3EU")}" autocomplete="postal-code" required />
              </div>
              <button type="button" class="lg-btn lg-btn-primary lg-btn-block" data-next-step="2">${esc(formLabels.startLabel || "Check local availability →")}</button>
              ${formLabels.helperNote === "" ? "" : `<p class="lg-helper-note">${esc(formLabels.helperNote || "Takes 30 seconds · 100% free")}</p>`}
            </div>

            <div class="lg-step" data-step="2" hidden>
              ${
                isSolar
                  ? ""
                  : `<fieldset class="lg-choice-fieldset">
                <legend class="lg-label">Current situation</legend>
                <div class="lg-radio-grid">${situationChipsHtml}</div>
              </fieldset>`
              }
              <div class="lg-field">
                <label for="lg-timeframe">${esc(renderer.timeframeLabel || "Preferred timeframe")}</label>
                <select id="lg-timeframe" name="timeframe">
                  <option value="asap">${isSolar ? "As soon as possible" : "As soon as possible (within 14 days)"}</option>
                  <option value="within-30-days"${isSolar ? "" : " selected"}>Within 30 days</option>
                  <option value="1-3-months">1–3 months</option>
                  <option value="budgeting"${isSolar ? " selected" : ""}>${isSolar ? "Just looking for now" : "Budgeting / research"}</option>
                </select>
              </div>
              <div class="lg-field">
                <label for="lg-notes">${esc(renderer.notesLabel || "Additional requirements (optional)")}</label>
                <textarea id="lg-notes" name="notes" rows="3" placeholder="${esc(renderer.notesPlaceholder || "")}"></textarea>
              </div>
              <div class="lg-btn-row">
                <button type="button" class="lg-btn lg-btn-ghost" data-prev-step="1">← Back</button>
                <button type="button" class="lg-btn lg-btn-primary" data-next-step="3">${isSolar ? "Continue to your details" : "Continue to contact"} →</button>
              </div>
            </div>

            <div class="lg-step" data-step="3" hidden>
              ${companyFieldHtml}
              <div class="lg-field">
                <label for="lg-name">Your name <span aria-hidden="true">*</span></label>
                <input id="lg-name" name="contactName" type="text" autocomplete="name" required />
              </div>
              <div class="lg-field">
                <label for="lg-email">${esc(renderer.emailLabel || "Email")} <span aria-hidden="true">*</span></label>
                <input id="lg-email" name="email" type="email" autocomplete="email" placeholder="${esc(renderer.emailPlaceholder || "name@example.co.uk")}" required />
              </div>
              <div class="lg-field">
                <label for="lg-phone">UK phone number <span aria-hidden="true">*</span></label>
                <input id="lg-phone" name="phone" type="tel" autocomplete="tel" placeholder="${esc(formLabels.phonePlaceholder || "0118 ... or 07...")}" required />
              </div>

              <fieldset class="lg-choice-fieldset">
                <legend class="lg-label">Preferred contact</legend>
                <div class="lg-radio-row">
                  <label class="lg-radio-chip">
                    <input type="radio" name="preferredContact" value="email-first" checked />
                    <span>Email first</span>
                  </label>
                  <label class="lg-radio-chip">
                    <input type="radio" name="preferredContact" value="phone-or-email" />
                    <span>Phone or email</span>
                  </label>
                </div>
              </fieldset>

              <div class="lg-hp" aria-hidden="true">
                <label for="lg-website">Leave blank</label>
                <input id="lg-website" name="website_url" type="text" tabindex="-1" autocomplete="off" />
              </div>

              <label class="lg-consent-box">
                <input type="checkbox" name="gdprConsent" required />
                <span>${esc(consentText)} <a href="${esc(joinPrefix(basePath, "/privacy/"))}" target="_blank" rel="noopener">Privacy policy</a>.</span>
              </label>

              <div class="lg-btn-row">
                <button type="button" class="lg-btn lg-btn-ghost" data-prev-step="2">← Back</button>
                <button type="submit" class="lg-btn lg-btn-primary" data-lg-submit>${esc(formLabels.submitLabel || "Request up to 3 quotes")}</button>
              </div>
              ${formLabels.reassurance === "" ? "" : `<p class="lg-reassurance">${esc(formLabels.reassurance || "100% free, no obligation · Max 3 local firms · No spam calls")}</p>`}
            </div>

            <p class="lg-form-status" data-lg-status role="status" aria-live="polite"></p>
          </form>

          <div class="lg-confirm-card" data-lg-confirm hidden role="status" aria-live="polite">
            <div class="lg-confirm-icon" aria-hidden="true">✓</div>
            <h3 class="lg-confirm-title" data-confirm-title>Enquiry received</h3>
            <p class="lg-confirm-meta">
              Reference: <strong data-confirm-ref>—</strong> · ${site.previewOnly ? "Estimate" : "Saved estimate"}: <strong data-confirm-estimate>—</strong>
            </p>
            <p class="lg-confirm-msg" data-confirm-message></p>
            <div class="lg-confirm-next"${site.previewOnly ? " hidden" : ""}>
              <div class="lg-confirm-next-title">What happens next</div>
              <ol class="lg-confirm-steps" data-confirm-steps>
                <li>We've emailed a copy of your specification and guide range.</li>
                <li>We match your postcode with up to 3 vetted local firms.</li>
                <li>Matched firms contact you using your preferred method for like-for-like quotes.</li>
              </ol>
            </div>
            <button type="button" class="lg-confirm-reset" data-confirm-reset>Calculate another estimate</button>
          </div>`;

  return `
    <div class="lg-calc-shell${compact ? " lg-calc-compact" : ""}${isSolar ? " lg-solar-calc" : ""}" data-lg-calc='${esc(JSON.stringify(widgetConfig))}'>
      <div class="lg-calc-grid${isSolar ? " lg-card" : ""}">
        <div class="${isSolar ? "" : "lg-card "}lg-calc-inputs">
          ${inputsHtml}
        </div>

        <div class="${isSolar ? "" : "lg-card "}lg-calc-result-card">
          ${resultHtml}
          ${isSolar ? "" : enquiryHtml}
        </div>
      </div>
      ${isSolar ? `<div class="lg-card lg-survey-card">${enquiryHtml}</div>` : ""}
      ${vettingStripHtml}
    </div>`;
}

function buildThemeStyleTag(site = {}) {
  const theme = site?.ui?.theme;
  if (!theme || typeof theme !== "object") return "";
  const safeColor = (val) => {
    const s = String(val || "").trim();
    return /^#[0-9a-fA-F]{3,8}$/.test(s) ? s : "";
  };
  const decls = [];
  const navy = safeColor(theme.navy);
  const accent = safeColor(theme.accent);
  const accentHover = safeColor(theme.accentHover);
  const accentSoft = safeColor(theme.accentSoft);
  if (navy) decls.push(`--lg-navy:${navy}`);
  if (accent) decls.push(`--lg-accent:${accent}`);
  if (accentHover) decls.push(`--lg-accent-hover:${accentHover}`);
  if (accentSoft) decls.push(`--lg-accent-soft:${accentSoft}`);
  if (!decls.length) return "";
  return `<style data-lg-theme>:root{${decls.join(";")};}</style>`;
}

function renderSepticComplianceDiagram() {
  return `
    <section class="lg-section lg-section-tight" aria-labelledby="gbr-diagram-heading">
      <div class="lg-container">
        <div class="lg-card lg-diagram-card">
          <div class="lg-eyebrow">England General Binding Rules (2020) — Visual Reference</div>
          <h2 id="gbr-diagram-heading" style="margin:0.25rem 0 0.4rem">Non-Compliant vs Compliant Off-Mains Discharges</h2>
          <p class="lg-small lg-muted" style="margin:0 0 1rem">Since 1 January 2020, septic tanks in England can no longer discharge directly to a ditch, stream, or river. Upgrades must use a BS EN 12566-3 sewage treatment plant or a compliant BS 6297 drainage field.</p>
          <div class="lg-diagram-wrap">
            <svg class="lg-diagram-desktop" viewBox="0 0 760 210" width="760" height="210" role="img" aria-label="Diagram comparing non-compliant septic tank watercourse discharge against compliant BS EN 12566-3 sewage treatment plant and BS 6297 drainage field options" xmlns="http://www.w3.org/2000/svg">
              <!-- Row 1: Non-Compliant -->
              <rect x="8" y="10" width="744" height="58" rx="10" fill="#fef2f2" stroke="#fecaca" stroke-width="1.5"/>
              <rect x="22" y="21" width="166" height="36" rx="7" fill="#ffffff" stroke="#fca5a5" stroke-width="1.2"/>
              <text x="105" y="43" text-anchor="middle" font-family="system-ui,sans-serif" font-size="13" font-weight="700" fill="#7f1d1d">Old Septic Tank</text>
              <path d="M196 39h68" stroke="#b91c1c" stroke-width="2.2" stroke-linecap="round"/>
              <path d="M257 33l8 6-8 6" fill="none" stroke="#b91c1c" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/>
              <rect x="272" y="21" width="218" height="36" rx="7" fill="#ffffff" stroke="#fca5a5" stroke-width="1.2"/>
              <text x="381" y="43" text-anchor="middle" font-family="system-ui,sans-serif" font-size="13" font-weight="600" fill="#7f1d1d">Ditch / Stream / Watercourse</text>
              <rect x="514" y="23" width="222" height="32" rx="16" fill="#b91c1c"/>
              <text x="625" y="43" text-anchor="middle" font-family="system-ui,sans-serif" font-size="12.5" font-weight="700" fill="#ffffff">✕ NON-COMPLIANT (GBR 2020)</text>

              <!-- Row 2: Compliant Option A (STP) -->
              <rect x="8" y="78" width="744" height="58" rx="10" fill="#ecfdf5" stroke="#a7f3d0" stroke-width="1.5"/>
              <rect x="22" y="89" width="166" height="36" rx="7" fill="#ffffff" stroke="#6ee7b7" stroke-width="1.2"/>
              <text x="105" y="105" text-anchor="middle" font-family="system-ui,sans-serif" font-size="12.5" font-weight="700" fill="#065f46">BS EN 12566-3</text>
              <text x="105" y="120" text-anchor="middle" font-family="system-ui,sans-serif" font-size="11" fill="#047857">Sewage Treatment Plant</text>
              <path d="M196 107h68" stroke="#047857" stroke-width="2.2" stroke-linecap="round"/>
              <path d="M257 101l8 6-8 6" fill="none" stroke="#047857" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/>
              <rect x="272" y="89" width="218" height="36" rx="7" fill="#ffffff" stroke="#6ee7b7" stroke-width="1.2"/>
              <text x="381" y="111" text-anchor="middle" font-family="system-ui,sans-serif" font-size="13" font-weight="600" fill="#065f46">Watercourse or Drainage Field</text>
              <rect x="514" y="91" width="222" height="32" rx="16" fill="#047857"/>
              <text x="625" y="111" text-anchor="middle" font-family="system-ui,sans-serif" font-size="12.5" font-weight="700" fill="#ffffff">✓ COMPLIANT UPGRADE</text>

              <!-- Row 3: Compliant Option B (Drainage Field) -->
              <rect x="8" y="146" width="744" height="58" rx="10" fill="#ecfdf5" stroke="#a7f3d0" stroke-width="1.5"/>
              <rect x="22" y="157" width="166" height="36" rx="7" fill="#ffffff" stroke="#6ee7b7" stroke-width="1.2"/>
              <text x="105" y="179" text-anchor="middle" font-family="system-ui,sans-serif" font-size="12.5" font-weight="700" fill="#065f46">Maintained Septic Tank</text>
              <path d="M196 175h68" stroke="#047857" stroke-width="2.2" stroke-linecap="round"/>
              <path d="M257 169l8 6-8 6" fill="none" stroke="#047857" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/>
              <rect x="272" y="157" width="218" height="36" rx="7" fill="#ffffff" stroke="#6ee7b7" stroke-width="1.2"/>
              <text x="381" y="173" text-anchor="middle" font-family="system-ui,sans-serif" font-size="12.5" font-weight="600" fill="#065f46">BS 6297 Drainage Field</text>
              <text x="381" y="188" text-anchor="middle" font-family="system-ui,sans-serif" font-size="11" fill="#047857">(Permeable soil, outside SPZ1)</text>
              <rect x="514" y="159" width="222" height="32" rx="16" fill="#047857"/>
              <text x="625" y="179" text-anchor="middle" font-family="system-ui,sans-serif" font-size="12.5" font-weight="700" fill="#ffffff">✓ COMPLIANT TO GROUND</text>
            </svg>
            <svg class="lg-diagram-mobile" viewBox="0 0 340 318" width="340" height="318" role="img" aria-label="Mobile diagram comparing non-compliant septic tank watercourse discharge against compliant BS EN 12566-3 sewage treatment plant and BS 6297 drainage field options" xmlns="http://www.w3.org/2000/svg">
              <!-- Card 1: Non-Compliant -->
              <rect x="4" y="6" width="332" height="94" rx="10" fill="#fef2f2" stroke="#fecaca" stroke-width="1.5"/>
              <rect x="14" y="16" width="312" height="32" rx="6" fill="#ffffff" stroke="#fca5a5" stroke-width="1.2"/>
              <text x="170" y="36" text-anchor="middle" font-family="system-ui,sans-serif" font-size="12" font-weight="700" fill="#7f1d1d">Old Septic Tank → Ditch / Watercourse</text>
              <rect x="46" y="58" width="248" height="30" rx="15" fill="#b91c1c"/>
              <text x="170" y="77" text-anchor="middle" font-family="system-ui,sans-serif" font-size="12" font-weight="700" fill="#ffffff">✕ NON-COMPLIANT (GBR 2020)</text>

              <!-- Card 2: Compliant STP -->
              <rect x="4" y="112" width="332" height="94" rx="10" fill="#ecfdf5" stroke="#a7f3d0" stroke-width="1.5"/>
              <rect x="14" y="122" width="312" height="32" rx="6" fill="#ffffff" stroke="#6ee7b7" stroke-width="1.2"/>
              <text x="170" y="142" text-anchor="middle" font-family="system-ui,sans-serif" font-size="11.5" font-weight="700" fill="#065f46">BS EN 12566-3 STP → Watercourse / Field</text>
              <rect x="46" y="164" width="248" height="30" rx="15" fill="#047857"/>
              <text x="170" y="183" text-anchor="middle" font-family="system-ui,sans-serif" font-size="12" font-weight="700" fill="#ffffff">✓ COMPLIANT UPGRADE</text>

              <!-- Card 3: Compliant Drainage Field -->
              <rect x="4" y="218" width="332" height="94" rx="10" fill="#ecfdf5" stroke="#a7f3d0" stroke-width="1.5"/>
              <rect x="14" y="228" width="312" height="32" rx="6" fill="#ffffff" stroke="#6ee7b7" stroke-width="1.2"/>
              <text x="170" y="248" text-anchor="middle" font-family="system-ui,sans-serif" font-size="11.5" font-weight="700" fill="#065f46">Septic Tank → BS 6297 Drainage Field</text>
              <rect x="46" y="270" width="248" height="30" rx="15" fill="#047857"/>
              <text x="170" y="289" text-anchor="middle" font-family="system-ui,sans-serif" font-size="12" font-weight="700" fill="#ffffff">✓ COMPLIANT TO GROUND</text>
            </svg>
          </div>
          <p class="lg-small lg-muted" style="margin:0.75rem 0 0">Applies to England under Environment Agency General Binding Rules. Wales (NRW) and Scotland (SEPA) operate separate registration and permit regimes.</p>
        </div>
      </div>
    </section>`;
}

function renderHeroImageFigure(heroImage) {
  if (!heroImage || typeof heroImage !== "object") return "";
  const src = String(heroImage.src || "").trim();
  if (!src || (!src.startsWith("/") && !src.startsWith("https://"))) {
    return "";
  }
  const width = Math.max(
    100,
    Number.parseInt(String(heroImage.width || 640), 10) || 640,
  );
  const height = Math.max(
    100,
    Number.parseInt(String(heroImage.height || 420), 10) || 420,
  );
  const alt = String(heroImage.alt || "").trim();
  const caption = String(heroImage.caption || "").trim();
  return `
          <figure class="lg-hero-media">
            <img src="${esc(src)}" alt="${esc(alt)}" width="${width}" height="${height}" decoding="async" fetchpriority="high" />
            ${caption ? `<figcaption>${esc(caption)}</figcaption>` : ""}
          </figure>`;
}

function renderLayout({
  site,
  basePath,
  origin,
  canonicalPath,
  title,
  description,
  bodyHtml,
  jsonLd = [],
  noindex = false,
  hasCalculator = false,
  extraScripts = [],
}) {
  const canonicalUrl = `${origin}${canonicalPath}`;
  const brand = site.brandName || "CleanDesk UK";
  const brandMark = site.brandMark || "CD";
  const ui = getSiteUi(site);
  const hasSurvey = Boolean(site.ui?.booking?.heading);
  const calculatorHref = joinPrefix(basePath, "/calculator/");
  const surveyHref = hasSurvey
    ? `${hasCalculator ? "" : calculatorHref}#roof-survey`
    : calculatorHref;
  const faviconSvg = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 32 32'><rect width='32' height='32' rx='6' fill='${ui.faviconBg}'/><text x='16' y='21' text-anchor='middle' font-family='system-ui,sans-serif' font-size='14' font-weight='700' fill='#ffffff'>${esc(brandMark).slice(0, 3)}</text></svg>`;
  const faviconHref = `data:image/svg+xml,${encodeURIComponent(faviconSvg)}`;
  const themeStyleTag = buildThemeStyleTag(site);
  const jsonLdTags = jsonLd
    .filter(Boolean)
    .map(
      (schema) =>
        `<script type="application/ld+json">${safeJsonLd(schema)}</script>`,
    )
    .join("\n    ");

  const scriptsHtml = [
    '<script src="/leadgen-chassis/app.js" defer></script>',
    ...extraScripts.map((src) => `<script src="${esc(src)}" defer></script>`),
  ].join("\n    ");

  return `<!doctype html>
<html lang="en-GB">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <title>${esc(title)}</title>
    <meta name="description" content="${esc(description)}" />
    <link rel="canonical" href="${esc(canonicalUrl)}" />
    ${noindex || site.previewOnly ? '<meta name="robots" content="noindex, nofollow" />' : '<meta name="robots" content="index, follow" />'}
    <meta property="og:site_name" content="${esc(brand)}" />
    <meta property="og:title" content="${esc(title)}" />
    <meta property="og:description" content="${esc(description)}" />
    <meta property="og:url" content="${esc(canonicalUrl)}" />
    <meta property="og:type" content="website" />
    <meta property="og:locale" content="en_GB" />
    <meta name="twitter:card" content="summary" />
    <meta name="twitter:title" content="${esc(title)}" />
    <meta name="twitter:description" content="${esc(description)}" />
    <link rel="icon" type="image/svg+xml" href="${faviconHref}" />
    <link rel="stylesheet" href="/leadgen-chassis/styles.css" />
    ${themeStyleTag}
    ${jsonLdTags}
  </head>
  <body>
    <a class="lg-skip" href="#main-content">Skip to main content</a>
    <header class="lg-header">
      <div class="lg-container lg-header-inner">
        <a class="lg-brand" href="${esc(joinPrefix(basePath, "/"))}">
          <span class="lg-brand-mark" aria-hidden="true">${esc(brandMark)}</span>
          <span>${esc(brand)}</span>
        </a>
        <button class="lg-nav-toggle" type="button" aria-expanded="false" aria-controls="lg-main-nav" data-nav-toggle>Menu</button>
        <nav id="lg-main-nav" class="lg-nav" aria-label="Primary">
          <a href="${esc(joinPrefix(basePath, "/calculator/"))}">Cost Calculator</a>
          <a href="${esc(joinPrefix(basePath, "/areas/"))}">${esc(ui.areasNavLabel)}</a>
          <a href="${esc(joinPrefix(basePath, "/guides/"))}">Guides &amp; Pricing</a>
          <a class="lg-btn lg-btn-primary lg-btn-sm"${hasSurvey ? " data-survey-cta" : ""} href="${esc(surveyHref)}">${esc(ui.navCtaLabel)}</a>
        </nav>
      </div>
    </header>

    <main id="main-content">
      ${bodyHtml}
    </main>

    <footer class="lg-footer">
      <div class="lg-container lg-footer-grid">
        <div>
          <p class="lg-footer-brand">${esc(brand)}</p>
          <p class="lg-small">${esc(site.independenceNotice || `${brand} is an independent UK pricing benchmark and quote-matching service. We are not a contractor; we match enquiries with up to 3 vetted local specialists.`)}</p>
        </div>
        <div>
          <h3>Tools &amp; Resources</h3>
          <ul>
            <li><a href="${esc(joinPrefix(basePath, "/calculator/"))}">${esc(ui.footerCalcLabel)}</a></li>
            <li><a href="${esc(joinPrefix(basePath, "/areas/"))}">${esc(ui.footerAreasLabel)}</a></li>
            <li><a href="${esc(joinPrefix(basePath, "/guides/"))}">${esc(ui.footerGuidesLabel)}</a></li>
          </ul>
        </div>
        <div>
          <h3>Compliance &amp; Legal</h3>
          <ul>
            <li><a href="${esc(joinPrefix(basePath, "/privacy/"))}">Privacy Policy &amp; GDPR</a></li>
            <li><a href="${esc(joinPrefix(basePath, "/terms/"))}">Terms of Use</a></li>
          </ul>
          <p class="lg-small">${site.previewOnly && site.officialContactUrl ? `<a href="${esc(site.officialContactUrl)}">Visit the official contact page</a>` : `Enquiries: <a href="mailto:${esc(site.contactEmail || "enquiries@cleandeskuk.co.uk")}">${esc(site.contactEmail || "enquiries@cleandeskuk.co.uk")}</a>`}</p>
        </div>
      </div>
    </footer>
    ${scriptsHtml}
  </body>
</html>`;
}

export function renderLeadgenHome({
  pack,
  basePath,
  origin,
  now = new Date(),
}) {
  const { site, locations, guides } = pack;
  const liveGuides = sortLiveGuidesNewestFirst(getLiveGuides(guides, now));
  const areaCards = locations
    .map(
      (loc) => `
      <a class="lg-card lg-area-card" href="${esc(joinPrefix(basePath, `/areas/${loc.slug}/`))}">
        <div class="lg-area-card-top">
          <h3>${esc(loc.name)}</h3>
          <span class="lg-badge">${esc(formatPriceBadge(loc.pricing))}</span>
        </div>
        <p class="lg-small lg-muted">${esc(loc.postcodes.join(", "))} · ${esc(getLocalHighlights(loc).slice(0, 2).join(", "))}</p>
        <p>${esc(loc.cardSummary)}</p>
        <span class="lg-link-arrow">View ${esc(loc.name)} ${site.ui?.areaCardAction ? esc(site.ui.areaCardAction) : "rates &amp; quotes"} →</span>
      </a>`,
    )
    .join("");

  const ui = getSiteUi(site);
  const guideCards = liveGuides
    .slice(0, 6)
    .map(
      (g) => `
      <a class="lg-card lg-guide-card" href="${esc(joinPrefix(basePath, `/guides/${g.slug}/`))}">
        <div class="lg-eyebrow">${esc(g.category || ui.guideCategoryDefault)}</div>
        <h3>${esc(g.title)}</h3>
        <p class="lg-muted">${esc(g.summary)}</p>
        <span class="lg-link-arrow">Read guide (${esc(g.readMinutes || 5)} min) →</span>
      </a>`,
    )
    .join("");

  const faq = renderFaqSection(site.homeFaqs || [], ui.homeFaqTitle);

  const howStepsHtml = ui.homeHowItWorks
    .map(
      (step, idx) => `
          <div class="lg-card">
            <span class="lg-step-num">${idx + 1}</span>
            <h3>${esc(step.title)}</h3>
            <p>${esc(step.body)}</p>
          </div>`,
    )
    .join("");

  const heroImageHtml = renderHeroImageFigure(site.heroImage);
  const complianceDiagramHtml =
    site.calculatorType === "septic-gbr" ? renderSepticComplianceDiagram() : "";

  const areasSection = `
    <section class="lg-section">
      <div class="lg-container">
        <div class="lg-section-head">
          <div>
            <h2>${esc(ui.homeAreasHeading)}</h2>
            <p class="lg-muted">${esc(ui.homeAreasDek)}</p>
          </div>
          <a class="lg-btn lg-btn-ghost" href="${esc(joinPrefix(basePath, pack.liveRegions?.[0] ? `/${pack.liveRegions[0].slug}/` : "/areas/"))}">${esc(ui.homeAreasCta)}</a>
        </div>
        <div class="lg-grid-3">${areaCards}</div>
      </div>
    </section>`;
  const guidesAndFaqBeforeAreas = site.ui?.homeGuidesAndFaqBeforeAreas;

  const bodyHtml = `
    <section class="lg-hero${heroImageHtml ? " lg-hero-with-media" : ""}">
      <div class="lg-container${heroImageHtml ? " lg-hero-grid" : ""}">
        <div>
          <div class="lg-eyebrow">${esc(site.heroEyebrow || "United Kingdom")}</div>
          <h1>${esc(site.heroTitle)}</h1>
          <p class="lg-hero-dek">${esc(site.heroSubtitle)}</p>
          ${site.ui?.heroCalculatorCta ? `<p><a class="lg-btn lg-btn-primary" href="#calculator">${esc(site.ui.heroCalculatorCta)}</a></p>` : ""}
          <div class="lg-trust-pills">
            ${(site.trustPoints || [])
              .map((pt) => `<span>${esc(pt)}</span>`)
              .join("")}
          </div>
        </div>
        ${heroImageHtml}
      </div>
    </section>

    <section class="lg-section lg-section-tight" id="calculator">
      <div class="lg-container">
        ${renderCalculatorWidget({ site, location: null, basePath, locations, regions: pack.regions })}
      </div>
    </section>

    ${complianceDiagramHtml}

    <section class="lg-section lg-section-alt">
      <div class="lg-container">
        <h2>How ${esc(site.brandName)} works</h2>
        <div class="lg-steps-grid">${howStepsHtml}
        </div>
      </div>
    </section>

    ${guidesAndFaqBeforeAreas ? "" : areasSection}

    <section class="lg-section lg-section-alt">
      <div class="lg-container">
        <div class="lg-section-head">
          <div>
            <h2>${esc(ui.homeGuidesHeading)}</h2>
            <p class="lg-muted">${esc(ui.homeGuidesDek)}</p>
          </div>
          <a class="lg-btn lg-btn-ghost" href="${esc(joinPrefix(basePath, "/guides/"))}">All guides →</a>
        </div>
        <div class="lg-grid-3">${guideCards}</div>
      </div>
    </section>

    ${faq.html}
    ${guidesAndFaqBeforeAreas ? areasSection : ""}`;

  const serviceSchema = {
    "@context": "https://schema.org",
    "@type": "Service",
    name: ui.serviceName,
    serviceType: ui.serviceType,
    description: site.metaDescription,
    areaServed: locations.map((l) => ({
      "@type": "AdministrativeArea",
      name: `${l.name}, ${l.county}`,
    })),
    provider: {
      "@type": "Organization",
      name: site.brandName,
      url: origin,
    },
  };

  return renderLayout({
    site,
    basePath,
    origin,
    canonicalPath: "/",
    hasCalculator: true,
    title: site.homeTitle || site.metaTitle || site.brandName,
    description: site.metaDescription,
    bodyHtml,
    jsonLd: [serviceSchema, faq.schema],
  });
}

export function renderLeadgenCalculatorPage({ pack, basePath, origin }) {
  const { site, locations } = pack;
  const ui = getSiteUi(site);
  const crumbs = renderBreadcrumbs(
    [
      { label: "Home", path: "/" },
      { label: ui.footerCalcLabel, path: "/calculator/" },
    ],
    { basePath, origin },
  );

  const bodyHtml = `
    <section class="lg-subhero">
      <div class="lg-container">
        ${crumbs.html}
        <h1>${esc(ui.footerCalcLabel)} (UK)</h1>
        <p class="lg-hero-dek">${esc(site.calculatorPageDek || site.heroSubtitle || "Calculate realistic UK cost ranges and request up to 3 vetted local quotes.")}</p>
      </div>
    </section>
    <section class="lg-section lg-section-tight">
      <div class="lg-container">
        ${renderCalculatorWidget({ site, location: null, basePath, locations, regions: pack.regions })}
      </div>
    </section>
    <section class="lg-section lg-section-alt">
      <div class="lg-container lg-prose">
        <h2>How the ${esc(site.brandName)} benchmark works</h2>
        <p>${esc(site.independenceNotice || "Our UK regional benchmarks give you a realistic cost guide before you invite local specialists to survey and quote.")}</p>
      </div>
    </section>`;

  const appSchema = {
    "@context": "https://schema.org",
    "@type": "WebApplication",
    name: `${site.brandName} ${ui.footerCalcLabel}`,
    url: `${origin}/calculator/`,
    applicationCategory: "BusinessApplication",
    operatingSystem: "Any",
    offers: { "@type": "Offer", price: "0", priceCurrency: "GBP" },
  };

  return renderLayout({
    site,
    basePath,
    origin,
    canonicalPath: "/calculator/",
    hasCalculator: true,
    title: `${ui.footerCalcLabel} (UK) | ${site.brandName}`,
    description:
      site.calculatorPageDek ||
      site.metaDescription ||
      `Calculate realistic UK costs with ${site.brandName}.`,
    bodyHtml,
    jsonLd: [crumbs.schema, appSchema],
  });
}

export function renderLeadgenAreasIndex({ pack, basePath, origin }) {
  const { site, locations, liveRegions = [], plannedRegions = [] } = pack;
  const ui = getSiteUi(site);
  const crumbs = renderBreadcrumbs(
    [
      { label: "Home", path: "/" },
      { label: ui.areasNavLabel, path: "/areas/" },
    ],
    { basePath, origin },
  );

  const renderLocationCards = (list) =>
    list
      .map(
        (loc) => `
      <a class="lg-card lg-area-card" href="${esc(joinPrefix(basePath, `/areas/${loc.slug}/`))}">
        <div class="lg-area-card-top">
          <h3>${esc(loc.name)}</h3>
          <span class="lg-badge">${esc(formatPriceBadge(loc.pricing))}</span>
        </div>
        <p class="lg-small lg-muted">${esc(loc.county)} · ${esc(loc.postcodes.join(", "))}</p>
        <p>${esc(loc.cardSummary)}</p>
        <p class="lg-small"><strong>Key areas:</strong> ${esc(getLocalHighlights(loc).join(", "))}</p>
        <span class="lg-link-arrow">Explore ${esc(loc.name)} benchmarks →</span>
      </a>`,
      )
      .join("");

  const regionSections = liveRegions.length
    ? liveRegions
        .map((reg) => {
          const regLocs =
            pack.locationsByRegion?.get(reg.slug.toLowerCase()) || [];
          return `
          <div class="lg-region-block">
            <div class="lg-section-head">
              <div>
                <h2>${esc(reg.name)} <span class="lg-badge">Live · ${regLocs.length} hubs</span></h2>
                <p class="lg-muted">${esc(reg.summary || "")}</p>
              </div>
              <a class="lg-btn lg-btn-ghost" href="${esc(joinPrefix(basePath, `/${reg.slug}/`))}">View ${esc(reg.name)} hub →</a>
            </div>
            <div class="lg-grid-2">${renderLocationCards(regLocs)}</div>
          </div>`;
        })
        .join("")
    : `<div class="lg-grid-2">${renderLocationCards(locations)}</div>`;

  const plannedHtml = plannedRegions.length
    ? `
    <section class="lg-section lg-section-alt">
      <div class="lg-container">
        <h2>Upcoming UK regions (Wave 2)</h2>
        <p class="lg-muted">We roll out one UK region at a time so every town page has verified local benchmarks and vetted regional contractors.</p>
        <div class="lg-grid-2">
          ${plannedRegions
            .map(
              (r) => `
            <div class="lg-card">
              <div class="lg-area-card-top">
                <h3>${esc(r.name)}</h3>
                <span class="lg-badge">Planned</span>
              </div>
              <p class="lg-small lg-muted">${esc((r.counties || []).join(", "))}</p>
              <p>${esc(r.summary || "")}</p>
            </div>`,
            )
            .join("")}
        </div>
      </div>
    </section>`
    : "";

  const bodyHtml = `
    <section class="lg-subhero">
      <div class="lg-container">
        ${crumbs.html}
        <h1>${esc(ui.areasHeading)}</h1>
        <p class="lg-hero-dek">${esc(ui.areasDek)}</p>
      </div>
    </section>
    <section class="lg-section">
      <div class="lg-container">
        ${regionSections}
      </div>
    </section>
    ${plannedHtml}`;

  return renderLayout({
    site,
    basePath,
    origin,
    canonicalPath: "/areas/",
    title: `${ui.areasHeading} & Local Rates | ${site.brandName}`,
    description: ui.areasDek,
    bodyHtml,
    jsonLd: [crumbs.schema],
  });
}

export function renderLeadgenRegionPage({ pack, region, basePath, origin }) {
  const { site, locationsByRegion } = pack;
  const ui = getSiteUi(site);
  const regionLocations =
    locationsByRegion?.get(String(region.slug || "").toLowerCase()) || [];

  const crumbs = renderBreadcrumbs(
    [
      { label: "Home", path: "/" },
      { label: ui.areasNavLabel, path: "/areas/" },
      { label: region.name, path: `/${region.slug}/` },
    ],
    { basePath, origin },
  );

  const cards = regionLocations
    .map(
      (loc) => `
      <a class="lg-card lg-area-card" href="${esc(joinPrefix(basePath, `/areas/${loc.slug}/`))}">
        <div class="lg-area-card-top">
          <h2>${esc(loc.name)}</h2>
          <span class="lg-badge">${esc(formatPriceBadge(loc.pricing))}</span>
        </div>
        <p class="lg-small lg-muted">${esc(loc.county)} · ${esc(loc.postcodes.join(", "))}</p>
        <p>${esc(loc.cardSummary)}</p>
        <p class="lg-small"><strong>Key areas:</strong> ${esc(getLocalHighlights(loc).join(", "))}</p>
        <span class="lg-link-arrow">Explore ${esc(loc.name)} benchmarks →</span>
      </a>`,
    )
    .join("");

  const regBadge =
    formatPriceBadge(region) || formatPriceBadge(site.defaultPricing);

  const bodyHtml = `
    <section class="lg-subhero">
      <div class="lg-container">
        ${crumbs.html}
        <div class="lg-eyebrow">${esc(region.name)} · ${regionLocations.length} Live Areas${regBadge ? ` · ${esc(regBadge)}` : ""}</div>
        <h1>${esc(ui.regionHeadingPrefix)} ${esc(region.name)}</h1>
        <p class="lg-hero-dek">${esc(region.summary || "")}</p>
      </div>
    </section>

    <section class="lg-section lg-section-tight" id="calculator">
      <div class="lg-container">
        ${renderCalculatorWidget({ site, location: null, region, basePath, locations: regionLocations, regions: [region] })}
      </div>
    </section>

    <section class="lg-section lg-section-alt">
      <div class="lg-container">
        <h2>${esc(region.name)} business hubs (${regionLocations.length})</h2>
        <p class="lg-muted">Counties covered: ${esc((region.counties || []).join(", "))}.</p>
        <div class="lg-grid-2">${cards}</div>
      </div>
    </section>`;

  const serviceSchema = {
    "@context": "https://schema.org",
    "@type": "Service",
    name: `${ui.serviceName} — ${region.name}`,
    serviceType: ui.serviceType,
    description: region.seoDescription || region.summary,
    areaServed: {
      "@type": "AdministrativeArea",
      name: region.name,
    },
    provider: {
      "@type": "Organization",
      name: site.brandName,
      url: origin,
    },
  };

  return renderLayout({
    site,
    basePath,
    origin,
    canonicalPath: `/${region.slug}/`,
    hasCalculator: true,
    title:
      region.seoTitle ||
      `${ui.serviceLabel} ${region.name} | ${site.brandName}`,
    description:
      region.seoDescription ||
      `Compare ${ui.serviceLabel.toLowerCase()} costs and vetted specialists across ${region.name}.`,
    bodyHtml,
    jsonLd: [crumbs.schema, serviceSchema],
  });
}

export function renderLeadgenLocationPage({
  pack,
  location,
  basePath,
  origin,
}) {
  const { site, locations, guides } = pack;
  const ui = getSiteUi(site);
  const b2bOnly = site.b2bOnly !== false;
  const serviceLabel =
    site.serviceLabel || (b2bOnly ? "Commercial office cleaning" : "Project");
  const regionObj = location.region
    ? pack.regionMap?.get(String(location.region).toLowerCase())
    : null;
  const crumbItems = [
    { label: "Home", path: "/" },
    { label: ui.areasNavLabel, path: "/areas/" },
  ];
  if (regionObj && regionObj.status === "live") {
    crumbItems.push({ label: regionObj.name, path: `/${regionObj.slug}/` });
  }
  crumbItems.push({ label: location.name, path: `/areas/${location.slug}/` });

  const crumbs = renderBreadcrumbs(crumbItems, { basePath, origin });

  const nearbyLocations = (location.nearbySlugs || [])
    .map((s) => pack.locationMap.get(String(s).toLowerCase()))
    .filter(Boolean);

  const faq = renderFaqSection(
    location.faqs || [],
    `${serviceLabel} FAQs in ${location.name}`,
  );

  const highlights = getLocalHighlights(location);
  const priceBadge = formatPriceBadge(location.pricing);

  const pricingRows = (
    location.exampleContracts ||
    location.exampleProjects ||
    []
  )
    .map((row) => {
      if (typeof row === "string") {
        const idx = row.lastIndexOf(":");
        const label = idx > -1 ? row.slice(0, idx).trim() : row;
        const range = idx > -1 ? row.slice(idx + 1).trim() : "";
        return `
      <tr>
        <td>${esc(label)}</td>
        <td>${esc(location.name)}</td>
        <td><strong>${esc(range)}</strong></td>
      </tr>`;
      }
      return `
      <tr>
        <td>${esc(row.profile || "")}</td>
        <td>${esc(row.frequency || row.scope || "")}</td>
        <td><strong>${esc(row.monthlyRange || row.priceRange || "")}</strong></td>
      </tr>`;
    })
    .join("");

  const bodyHtml = `
    <section class="lg-subhero">
      <div class="lg-container">
        ${crumbs.html}
        <div class="lg-eyebrow">${esc(location.county)} · ${esc(location.postcodes.join(" · "))}</div>
        <h1>${esc(ui.regionHeadingPrefix)} ${esc(location.name)}</h1>
        <p class="lg-hero-dek">${esc(location.heroSummary)}</p>
        <div class="lg-trust-pills">
          ${priceBadge ? `<span>Local benchmark: ${esc(priceBadge)}</span>` : ""}
          ${site.previewOnly ? "<span>Home solar and battery storage</span><span>Roof survey booking preview</span>" : `<span>${b2bOnly ? "Strict B2B commercial quotes" : "UK homeowner &amp; property quotes"}</span><span>Up to 3 vetted local firms</span>`}
        </div>
      </div>
    </section>

    <section class="lg-section lg-section-tight" id="calculator">
      <div class="lg-container">
        ${renderCalculatorWidget({ site, location, basePath, locations, regions: pack.regions })}
      </div>
    </section>

    <section class="lg-section lg-section-alt">
      <div class="lg-container lg-two-col">
        <div class="lg-prose">
          <h2>Local overview in ${esc(location.name)}</h2>
          <p>${esc(location.localOverview)}</p>
          <h3>${b2bOnly ? "Business parks &amp; commercial districts covered" : "Local areas &amp; coverage highlights"}</h3>
          <ul class="lg-tag-list">
            ${highlights.map((bp) => `<li>${esc(bp)}</li>`).join("")}
          </ul>
          ${location.accessNotes ? `<h3>Local site &amp; contractor notes</h3><p>${esc(location.accessNotes)}</p>` : ""}
        </div>

        <div>
          <div class="lg-card">
            <h2>Typical ${esc(location.name)} guide prices</h2>
            <p class="lg-small lg-muted">Indicative 2026/27 local price bands in ${esc(location.postcodes.join(", "))}.</p>
            <div class="lg-table-wrap">
              <table class="lg-table">
                <thead>
                  <tr><th>Profile</th><th>${b2bOnly ? "Schedule" : "Scope"}</th><th>Guide price</th></tr>
                </thead>
                <tbody>${pricingRows}</tbody>
              </table>
            </div>
            ${location.sectorMix ? `<h3>Local context in ${esc(location.name)}</h3><p class="lg-small">${esc(location.sectorMix)}</p>` : ""}
          </div>
        </div>
      </div>
    </section>

    ${faq.html}

    <section class="lg-section lg-section-alt">
      <div class="lg-container lg-two-col">
        <div>
          <h2>Nearby ${esc(regionObj?.name || "UK")} areas</h2>
          <div class="lg-link-chips">
            ${nearbyLocations
              .map(
                (n) =>
                  `<a class="lg-chip-link" href="${esc(joinPrefix(basePath, `/areas/${n.slug}/`))}">${esc(n.name)} →</a>`,
              )
              .join("")}
          </div>
        </div>
        <div>
          <h2>${esc(ui.footerGuidesLabel)}</h2>
          <ul class="lg-plain-links">
            ${guides
              .slice(0, 3)
              .map(
                (g) =>
                  `<li><a href="${esc(joinPrefix(basePath, `/guides/${g.slug}/`))}">${esc(g.title)}</a></li>`,
              )
              .join("")}
          </ul>
        </div>
      </div>
    </section>`;

  const serviceSchema = {
    "@context": "https://schema.org",
    "@type": "Service",
    name: `${serviceLabel} Quotes in ${location.name}`,
    serviceType: serviceLabel,
    description: location.metaDescription,
    areaServed: {
      "@type": "AdministrativeArea",
      name: location.name,
      containedInPlace: {
        "@type": "AdministrativeArea",
        name: location.county,
      },
    },
    provider: {
      "@type": "Organization",
      name: site.brandName,
      url: origin,
    },
  };

  return renderLayout({
    site,
    basePath,
    origin,
    canonicalPath: `/areas/${location.slug}/`,
    hasCalculator: true,
    title:
      location.metaTitle ||
      `${serviceLabel} ${location.name} — 2026/27 Costs & Quotes | ${site.brandName}`,
    description: location.metaDescription,
    bodyHtml,
    jsonLd: [crumbs.schema, serviceSchema, faq.schema],
  });
}

export function renderLeadgenGuidesIndex({
  pack,
  basePath,
  origin,
  now = new Date(),
}) {
  const { site, guides } = pack;
  const ui = getSiteUi(site);
  const liveGuides = sortLiveGuidesNewestFirst(getLiveGuides(guides, now));
  const crumbs = renderBreadcrumbs(
    [
      { label: "Home", path: "/" },
      { label: "Guides & Pricing", path: "/guides/" },
    ],
    { basePath, origin },
  );

  const cards = liveGuides
    .map(
      (g) => `
      <a class="lg-card lg-guide-card" href="${esc(joinPrefix(basePath, `/guides/${g.slug}/`))}">
        <div class="lg-eyebrow">${esc(g.category || ui.guideCategoryDefault)} · ${esc(g.readMinutes || 5)} min read</div>
        <h2>${esc(g.title)}</h2>
        <p class="lg-muted">${esc(g.summary)}</p>
        <span class="lg-link-arrow">Read guide →</span>
      </a>`,
    )
    .join("");

  const bodyHtml = `
    <section class="lg-subhero">
      <div class="lg-container">
        ${crumbs.html}
        <h1>${esc(ui.guidesIndexHeading)}</h1>
        <p class="lg-hero-dek">${esc(ui.guidesIndexDek)}</p>
      </div>
    </section>
    <section class="lg-section">
      <div class="lg-container">
        <div class="lg-grid-2">${cards}</div>
      </div>
    </section>`;

  return renderLayout({
    site,
    basePath,
    origin,
    canonicalPath: "/guides/",
    title: ui.guidesIndexTitle,
    description: ui.guidesIndexMetaDescription,
    bodyHtml,
    jsonLd: [crumbs.schema],
  });
}

export function renderLeadgenGuidePage({
  pack,
  guide,
  basePath,
  origin,
  now = new Date(),
}) {
  const { site, locations, guides } = pack;
  const liveGuides = sortLiveGuidesNewestFirst(getLiveGuides(guides, now));
  const displayDate =
    guide.updatedAt || guide.publishAt || site.updatedAt || "2026-12-12";
  const publishedDate =
    guide.publishAt || guide.updatedAt || site.updatedAt || "2026-12-12";
  const crumbs = renderBreadcrumbs(
    [
      { label: "Home", path: "/" },
      { label: "Guides & Pricing", path: "/guides/" },
      { label: guide.title, path: `/guides/${guide.slug}/` },
    ],
    { basePath, origin },
  );

  const sectionsHtml = (guide.sections || [])
    .map(
      (s) => `
      <section class="lg-guide-section">
        <h2>${esc(s.heading)}</h2>
        ${(Array.isArray(s.paragraphs) ? s.paragraphs : s.body ? [s.body] : []).map((p) => `<p>${esc(p)}</p>`).join("")}
        ${
          Array.isArray(s.bullets) && s.bullets.length
            ? `<ul>${s.bullets.map((b) => `<li>${esc(b)}</li>`).join("")}</ul>`
            : ""
        }
        ${(s.sources || [])
          .filter((source) => /^https:\/\//i.test(source.url))
          .map(
            (source) =>
              `<p><a href="${esc(source.url)}">${esc(source.label)}</a></p>`,
          )
          .join("")}
      </section>`,
    )
    .join("");

  const faq = renderFaqSection(guide.faqs || [], "Key questions");
  const explicitRelated = Array.isArray(guide.relatedGuides)
    ? guide.relatedGuides
        .map((slug) =>
          liveGuides.find(
            (g) =>
              g.slug !== guide.slug &&
              g.slug === String(slug || "").toLowerCase(),
          ),
        )
        .filter(Boolean)
    : [];
  const relatedSeen = new Set(explicitRelated.map((g) => g.slug));
  const relatedGuides = [
    ...explicitRelated,
    ...liveGuides.filter(
      (g) => g.slug !== guide.slug && !relatedSeen.has(g.slug),
    ),
  ].slice(0, 3);
  const featuredLocations =
    Array.isArray(guide.relatedLocations) && guide.relatedLocations.length
      ? guide.relatedLocations
          .map((slug) =>
            pack.locationMap?.get(String(slug || "").toLowerCase()),
          )
          .filter(Boolean)
      : locations.slice(0, 6);

  const ui = getSiteUi(site);
  const bodyHtml = `
    <article>
      <section class="lg-subhero">
        <div class="lg-container">
          ${crumbs.html}
          <div class="lg-eyebrow">${esc(guide.category || ui.guideCategoryDefault)} · Updated ${esc(displayDate)} · ${esc(guide.readMinutes || 5)} min read</div>
          <h1>${esc(guide.title)}</h1>
          <p class="lg-hero-dek">${esc(guide.summary)}</p>
        </div>
      </section>

      <section class="lg-section">
        <div class="lg-container lg-prose">
          ${sectionsHtml}
          <div class="lg-cta-band">
            <div>
              <h2>${esc(ui.guideCtaHeading)}</h2>
              <p class="lg-muted">${esc(ui.guideCtaDek)}</p>
            </div>
            <a class="lg-btn lg-btn-primary" href="${esc(joinPrefix(basePath, "/calculator/"))}">${esc(ui.guideCtaButton)}</a>
          </div>
        </div>
      </section>

      ${faq.html}

      <section class="lg-section lg-section-alt">
        <div class="lg-container lg-two-col">
          <div>
            <h2>${esc(ui.moreGuidesHeading)}</h2>
            <ul class="lg-plain-links">
              ${relatedGuides
                .map(
                  (g) =>
                    `<li><a href="${esc(joinPrefix(basePath, `/guides/${g.slug}/`))}">${esc(g.title)}</a></li>`,
                )
                .join("")}
            </ul>
          </div>
          <div>
            <h2>${esc(ui.localHubsHeading)}</h2>
            <div class="lg-link-chips">
              ${featuredLocations
                .map(
                  (loc) =>
                    `<a class="lg-chip-link" href="${esc(joinPrefix(basePath, `/areas/${loc.slug}/`))}">${esc(loc.name)}</a>`,
                )
                .join("")}
            </div>
          </div>
        </div>
      </section>
    </article>`;

  const articleSchema = {
    "@context": "https://schema.org",
    "@type": "Article",
    headline: guide.title,
    description: guide.summary,
    dateModified: displayDate,
    datePublished: publishedDate,
    author: { "@type": "Organization", name: site.brandName },
    publisher: { "@type": "Organization", name: site.brandName, url: origin },
  };

  return renderLayout({
    site,
    basePath,
    origin,
    canonicalPath: `/guides/${guide.slug}/`,
    title: `${guide.title} | ${site.brandName}`,
    description: guide.summary,
    bodyHtml,
    jsonLd: [crumbs.schema, articleSchema, faq.schema],
  });
}

export function renderLeadgenLegalPage({ pack, kind, basePath, origin }) {
  const { site } = pack;
  const isPrivacy = kind === "privacy";
  const pageTitle = isPrivacy ? "Privacy Policy & UK GDPR" : "Terms of Use";
  const canonicalPath = isPrivacy ? "/privacy/" : "/terms/";
  const email =
    site.contactEmail || `enquiries@${site.slug || "example"}.co.uk`;
  const officialContactLink =
    site.previewOnly && site.officialContactUrl
      ? `<a href="${esc(site.officialContactUrl)}">the official ${esc(site.brandName)} contact page</a>`
      : "";
  const emailLink = `<a href="mailto:${esc(email)}">${esc(email)}</a>`;
  const isB2b = site.b2bOnly !== false;
  const country = site.countryName || "United Kingdom";
  const serviceLabel =
    site.serviceLabel || site.serviceName || "specialist quote comparison";
  const serviceLower = serviceLabel.toLowerCase();
  const specialistLabel = site.specialistLabel || "vetted local specialists";
  const legal = site.legalOverrides || {};
  const estimateBasis =
    site.estimateUnit === "project"
      ? "indicative project cost ranges"
      : "monthly and hourly estimates";

  const crumbs = renderBreadcrumbs(
    [
      { label: "Home", path: "/" },
      { label: pageTitle, path: canonicalPath },
    ],
    { basePath, origin },
  );

  const whoWeAreText =
    legal.whoWeAre ||
    `${site.brandName} is an independent ${country} ${isB2b ? "B2B " : ""}pricing benchmark and quote-matching service for ${serviceLower}. We are an independent comparison hub and do not carry out the work ourselves.`;
  const whatWeCollectText =
    legal.whatWeCollect ||
    (isB2b
      ? "When you submit a quote request, we collect your company name, contact name, work email, UK phone number, postcode, project specification from the calculator, and the exact timestamp and wording of your GDPR consent."
      : "When you submit a quote request, we collect your name, email address, UK phone number, property postcode, project specification from the calculator, and the exact timestamp and wording of your GDPR consent.");
  const lawfulBasisText =
    legal.lawfulBasis ||
    `We process and share your enquiry strictly on the basis of your explicit consent (UK GDPR Article 6(1)(a)). Your enquiry is shared with up to 3 ${specialistLabel} covering your area solely so they can provide like-for-like quotes. Your details are never passed to unrelated third-party marketing lists.`;
  const retentionText =
    legal.retention ||
    "Enquiry records are retained for up to 24 months for quote matching, service quality, and legal compliance, after which they are deleted or anonymised.";
  const termsServiceText =
    legal.termsService ||
    `${site.brandName} provides indicative ${serviceLower} cost calculators, regional pricing guides, and introductions to independent ${specialistLabel}. We do not perform the work ourselves and are not party to any contract agreed between you and a specialist.`;
  const termsEstimatesText =
    legal.termsEstimates ||
    `All ${estimateBasis} generated by our calculator are guide ranges based on typical ${country} regional rates. Final pricing is always subject to an on-site survey, formal specification, and written quotation from the matched specialist.`;
  const termsScopeHeading = isB2b
    ? "Commercial B2B enquiries only"
    : "Eligibility & project scope";
  const termsScopeText =
    legal.termsScope ||
    (isB2b
      ? `This website is intended solely for ${country} businesses, commercial managers, and commercial premises. Domestic residential enquiries are not supported.`
      : `This website is intended for ${country} property owners and project enquiries looking to compare quotes from independent ${specialistLabel}.`);

  const content = isPrivacy
    ? `
      <h2>Who we are</h2>
      <p>${esc(whoWeAreText)}</p>
      <h2>What data we collect</h2>
      <p>${esc(whatWeCollectText)}</p>
      <h2>Lawful basis &amp; how we share your enquiry</h2>
      <p>${esc(lawfulBasisText)}</p>
      <h2>Retention &amp; your rights</h2>
      <p>${esc(retentionText)} ${officialContactLink ? `For privacy questions, use ${officialContactLink}.` : `Under UK GDPR you may request access, correction, or erasure of your data at any time by emailing ${emailLink}.`} You also have the right to complain to the UK Information Commissioner's Office (ICO).</p>`
    : `
      <h2>${site.previewOnly ? "Calculator and roof survey preview" : "Independent comparison &amp; quote-matching service"}</h2>
      <p>${esc(termsServiceText)}</p>
      <h2>Indicative estimates only</h2>
      <p>${esc(termsEstimatesText)}</p>
      <h2>${esc(termsScopeHeading)}</h2>
      <p>${esc(termsScopeText)}</p>
      <h2>Contact</h2>
      <p>${officialContactLink ? `For an actual solar enquiry, use ${officialContactLink}.` : `For questions about these terms or directory listings, email ${emailLink}.`}</p>`;

  const bodyHtml = `
    <section class="lg-subhero">
      <div class="lg-container">
        ${crumbs.html}
        <h1>${esc(pageTitle)}</h1>
        <p class="lg-hero-dek">Last updated: ${esc(site.updatedAt || "2026-12-12")}</p>
      </div>
    </section>
    <section class="lg-section">
      <div class="lg-container lg-prose">${content}</div>
    </section>`;

  return renderLayout({
    site,
    basePath,
    origin,
    canonicalPath,
    title: `${pageTitle} | ${site.brandName}`,
    description: `${pageTitle} for ${site.brandName}.`,
    bodyHtml,
    jsonLd: [crumbs.schema],
  });
}

export function renderLeadgenDeskPage({
  pack,
  basePath,
  origin,
  now = new Date(),
}) {
  const { site, locations } = pack;
  const tenantId = site.tenantId || site.slug;
  const liveGuides = getLiveGuides(pack.guides, now);
  const scheduledGuides = getScheduledGuides(pack.guides, now);
  const nextScheduled = scheduledGuides[0] || null;
  const indexNowKey = String(site.indexNowKey || "").trim();
  const hasIndexNow = Boolean(
    indexNowKey && /^[a-zA-Z0-9-]{8,128}$/.test(indexNowKey),
  );
  const deskConfig = {
    tenantId,
    brandName: site.brandName,
    locations: locations.map((l) => ({ slug: l.slug, name: l.name })),
    regions: (pack.regions || []).map((r) => r.slug),
    liveGuideCount: liveGuides.length,
    scheduledGuideCount: scheduledGuides.length,
    nextGuidePublishAt: nextScheduled ? String(nextScheduled.publishAt) : null,
    hasIndexNow,
  };
  const indexNowControlsHtml = `
            <div style="margin-top:0.65rem;display:flex;align-items:center;gap:0.6rem;flex-wrap:wrap">
              ${hasIndexNow ? '<button type="button" class="lg-btn lg-btn-ghost lg-btn-sm" data-desk-indexnow>Ping Bing IndexNow</button><span class="lg-small lg-muted" data-desk-indexnow-status role="status"></span>' : ""}
              <button type="button" class="lg-btn lg-btn-ghost lg-btn-sm" data-desk-test-digest>Send test digest</button>
              <span class="lg-small lg-muted" data-desk-digest-status role="status"></span>
            </div>`;
  const emptyQueueBannerHtml =
    scheduledGuides.length === 0
      ? `
            <div style="margin-top:0.55rem">
              <span class="lg-badge lg-badge-amber" data-desk-queue-empty>Guide queue empty — ready to queue next 4–6 guides or check Wave 2 gates</span>
            </div>`
      : "";
  const scheduledSummaryHtml = `
          <div class="lg-card" data-desk-scheduled-guides style="margin-bottom:1.25rem">
            <div class="lg-area-card-top">
              <strong>Scheduled Guides</strong>
              <span class="lg-badge">${esc(scheduledGuides.length)} queued · ${esc(liveGuides.length)} live</span>
            </div>
            ${emptyQueueBannerHtml}
            <p class="lg-small lg-muted" style="margin:0.4rem 0 0">
              ${
                nextScheduled
                  ? `Next publish: <strong>${esc(nextScheduled.publishAt)}</strong> — ${esc(nextScheduled.title)}`
                  : "No future guides queued. Add a <code>publishAt</code> ISO date in <code>guides.json</code> to schedule upcoming guides."
              }
            </p>
            ${indexNowControlsHtml}
            ${
              scheduledGuides.length > 0
                ? `<details style="margin-top:0.5rem">
                    <summary class="lg-small" style="cursor:pointer">View drip queue (${esc(scheduledGuides.length)})</summary>
                    <ul class="lg-plain-links lg-small" style="margin-top:0.4rem">
                      ${scheduledGuides
                        .map(
                          (g) =>
                            `<li><strong>${esc(g.publishAt)}</strong> — ${esc(g.title)}</li>`,
                        )
                        .join("")}
                    </ul>
                  </details>`
                : ""
            }
          </div>`;

  const bodyHtml = `
    <section class="lg-subhero">
      <div class="lg-container">
        <div class="lg-eyebrow">Protected Owner Workspace</div>
        <h1>${esc(site.brandName)} — Lead Desk</h1>
        <p class="lg-hero-dek">${esc(getSiteUi(site).deskDek)}</p>
      </div>
    </section>

    <section class="lg-section" data-lg-desk='${esc(JSON.stringify(deskConfig))}'>
      <div class="lg-container">
        <div class="lg-card" data-desk-auth>
          <h2>Sign in to Lead Desk</h2>
          <p class="lg-muted">Sign in with your Desk password, or unlock using the platform admin / site desk API key.</p>
          <div class="lg-desk-auth-row">
            <input type="password" id="lg-desk-password" placeholder="Desk password" autocomplete="current-password" />
            <button type="button" class="lg-btn lg-btn-primary" data-desk-password-login>Sign in with password</button>
          </div>
          <div class="lg-desk-auth-row" style="margin-top:0.65rem">
            <input type="password" id="lg-desk-key" placeholder="Admin or Desk API key" autocomplete="off" />
            <button type="button" class="lg-btn lg-btn-ghost" data-desk-unlock>Unlock with API key</button>
          </div>
          <p class="lg-form-status" data-desk-auth-msg role="status"></p>
        </div>

        <div data-desk-app hidden>
          ${scheduledSummaryHtml}
          <div class="lg-desk-toolbar">
            <div class="lg-field">
              <label for="lg-filter-status">Status</label>
              <select id="lg-filter-status" data-filter-status>
                <option value="">All statuses</option>
                <option value="new">New</option>
                <option value="sent_to_partner">Sent to partner</option>
                <option value="billed">Billed</option>
                <option value="archived">Archived</option>
              </select>
            </div>
            <div class="lg-field">
              <label for="lg-filter-area">Area</label>
              <select id="lg-filter-area" data-filter-area>
                <option value="">All areas</option>
                ${locations.map((l) => `<option value="${esc(l.slug)}">${esc(l.name)}</option>`).join("")}
              </select>
            </div>
            <button type="button" class="lg-btn lg-btn-ghost" data-desk-refresh>Refresh</button>
          </div>

          <h2>Enquiries</h2>
          <div class="lg-desk-leads" data-desk-leads>Loading enquiries…</div>

          <hr class="lg-divider" />

          <div class="lg-two-col">
            <div>
              <h2>Local Partners</h2>
              <div data-desk-partners>Loading partners…</div>
            </div>
            <div class="lg-card">
              <h2 data-partner-form-title>Add / Update Partner</h2>
              <form data-partner-form>
                <input type="hidden" name="id" value="" />
                <div class="lg-field"><label>Company name *</label><input name="company_name" required /></div>
                <div class="lg-field"><label>Contact name</label><input name="contact_name" /></div>
                <div class="lg-field"><label>Email *</label><input name="email" type="email" required /></div>
                <div class="lg-field"><label>Phone</label><input name="phone" /></div>
                <div class="lg-field">
                  <label>Covered hubs (comma-separated slugs, e.g. reading,guildford)</label>
                  <input name="locations" placeholder="reading,basingstoke" />
                </div>
                <div class="lg-field-grid">
                  <div class="lg-field">
                    <label>Billing model</label>
                    <select name="billing_model">
                      <option value="per_lead">Per lead</option>
                      <option value="retainer">Monthly retainer</option>
                    </select>
                  </div>
                  <div class="lg-field">
                    <label>Price (£ GBP)</label>
                    <input name="price_gbp" type="number" min="0" value="75" />
                  </div>
                </div>
                <div class="lg-field"><label>Notes</label><textarea name="notes" rows="2"></textarea></div>
                <div class="lg-form-actions">
                  <button type="submit" class="lg-btn lg-btn-primary">Save partner</button>
                  <button type="button" class="lg-btn lg-btn-ghost" data-partner-cancel hidden>Cancel edit</button>
                </div>
                <p class="lg-form-status" data-partner-status role="status"></p>
              </form>
            </div>
          </div>
        </div>
      </div>
    </section>`;

  return renderLayout({
    site,
    basePath,
    origin,
    canonicalPath: "/desk/",
    title: `Lead Desk | ${site.brandName}`,
    description: "Private owner lead management workspace.",
    bodyHtml,
    noindex: true,
    extraScripts: ["/leadgen-chassis/desk.js"],
  });
}

export function renderLeadgenLlmsTxt({
  pack,
  basePath = "",
  origin = "",
  now = new Date(),
}) {
  const { site, locations = [], guides = [] } = pack;
  const cleanOrigin = String(origin || "").replace(/\/+$/, "");
  const cleanBase = String(basePath || "").replace(/\/+$/, "");
  const fullUrl = (path) => `${cleanOrigin}${cleanBase}${path}`;
  const liveRegions = (site.regions || []).filter((r) => r.status === "live");
  const liveGuides = sortLiveGuidesNewestFirst(getLiveGuides(guides, now));

  const formatRate = (loc) => {
    const p = loc?.pricing || {};
    if (typeof p.hourlyLow === "number" && typeof p.hourlyHigh === "number") {
      return `£${p.hourlyLow.toFixed(2)}–£${p.hourlyHigh.toFixed(2)}/hr + VAT`;
    }
    if (typeof p.projectLow === "number" && typeof p.projectHigh === "number") {
      return `£${p.projectLow.toLocaleString("en-GB")}–£${p.projectHigh.toLocaleString("en-GB")} installed`;
    }
    return "";
  };

  const lines = [
    `# ${site.brandName || "UK Lead-Gen Hub"}`,
    "",
    `> ${site.metaDescription || site.heroSubtitle || site.serviceName || ""}`,
    "",
    `Service: ${site.serviceName || site.serviceLabel || ""}`,
    `Coverage: ${site.countryName || "United Kingdom"}${liveRegions.length ? ` (Live Wave 1: ${liveRegions.map((r) => r.name).join(", ")})` : ""}`,
    site.previewOnly
      ? `Model: ${site.independenceNotice} Preview submissions are not stored or forwarded.`
      : `Model: Independent UK pricing benchmark and quote comparison. With explicit UK GDPR consent, enquiries are shared with up to 3 vetted local specialists covering the postcode.`,
    "",
    "## Key Tools & Pages",
    `- [Homepage](${fullUrl("/")}) — ${site.homeTitle || site.brandName}`,
    `- [Cost Calculator](${fullUrl("/calculator/")}) — Interactive 2026/27 UK price benchmark calculator`,
    `- [UK Coverage Areas](${fullUrl("/areas/")}) — Live regional and local pricing hubs`,
    ...liveRegions.map(
      (r) =>
        `- [${r.name} Hub](${fullUrl(`/${r.slug}/`)}) — ${r.seoDescription || r.summary || ""}`,
    ),
    `- [UK Guides](${fullUrl("/guides/")}) — Plain-English 2026/27 UK cost, compliance, and buyer guides`,
    `- [XML Sitemap](${cleanOrigin}/sitemap.xml)`,
  ];

  if (locations.length) {
    lines.push("", "## Live UK Coverage & 2026/27 Pricing Benchmarks");
    for (const loc of locations) {
      const rate = formatRate(loc);
      const postcodes =
        Array.isArray(loc.postcodes) && loc.postcodes.length
          ? ` (${loc.postcodes.slice(0, 6).join(", ")}${loc.postcodes.length > 6 ? "…" : ""})`
          : "";
      const county =
        loc.county && loc.county !== loc.name ? `, ${loc.county}` : "";
      lines.push(
        `- [${loc.name}${county}](${fullUrl(`/areas/${loc.slug}/`)})${postcodes}${rate ? `: ${rate}` : ""}`,
      );
    }
  }

  if (liveGuides.length) {
    lines.push("", "## UK Guides");
    for (const g of liveGuides) {
      const summary = g.summary || g.metaDescription || "";
      lines.push(
        `- [${g.title}](${fullUrl(`/guides/${g.slug}/`)})${summary ? ` — ${summary}` : ""}`,
      );
    }
  }

  if (Array.isArray(site.homeFaqs) && site.homeFaqs.length) {
    lines.push("", "## Key UK FAQs");
    for (const faq of site.homeFaqs) {
      if (!faq?.q || !faq?.a) continue;
      lines.push(`- **${faq.q}** ${faq.a}`);
    }
  }

  lines.push("");
  return lines.join("\n");
}
