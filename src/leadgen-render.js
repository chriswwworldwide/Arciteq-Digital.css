// src/leadgen-render.js
// Pure server-side HTML renderer for every vertical: "leadgen" page:
// home, calculator, areas index, distinct town/county page, guides index,
// authority guide, privacy, terms, and Lead Desk (noindex).

import { ADDON_MONTHLY_GBP } from "./leadgen-calculator.js";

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

function renderCalculatorWidget({
  site,
  location,
  region = null,
  basePath,
  locations,
  regions = [],
  compact = false,
}) {
  const fallbackPricing = (region?.hourlyLow != null &&
  region?.hourlyHigh != null
    ? { hourlyLow: region.hourlyLow, hourlyHigh: region.hourlyHigh }
    : null) ||
    site.defaultPricing || { hourlyLow: 20, hourlyHigh: 26 };
  const pricing = location?.pricing || fallbackPricing;
  const activeSlug = location?.slug || "";
  const activeAreaName =
    location?.name ||
    region?.name ||
    site.countryName ||
    site.regionName ||
    "UK";
  const tenantId = site.tenantId || site.slug || "cleandeskuk";
  const consentText =
    site.gdprConsentText ||
    "I agree to my enquiry being shared with up to 3 vetted local commercial office cleaning specialists to provide quotes.";

  const addonChecks = Object.entries(ADDON_MONTHLY_GBP)
    .map(
      ([key, info]) => `
        <label class="lg-check-chip">
          <input type="checkbox" name="addons" value="${esc(key)}" />
          <span>${esc(info.label)}</span>
        </label>`,
    )
    .join("");

  const liveRegions = (regions || []).filter((r) => r?.status === "live");
  const areaOptions =
    liveRegions.length > 0
      ? liveRegions
          .map((reg) => {
            const regLocs = (locations || []).filter(
              (l) =>
                String(l.region || "").toLowerCase() === reg.slug.toLowerCase(),
            );
            if (!regLocs.length) return "";
            const opts = regLocs
              .map(
                (loc) =>
                  `<option value="${esc(loc.slug)}"${loc.slug === activeSlug ? " selected" : ""} data-low="${esc(loc.pricing?.hourlyLow ?? pricing.hourlyLow)}" data-high="${esc(loc.pricing?.hourlyHigh ?? pricing.hourlyHigh)}">${esc(loc.name)}</option>`,
              )
              .join("");
            return `<optgroup label="${esc(reg.name)}">${opts}</optgroup>`;
          })
          .join("")
      : (locations || [])
          .map(
            (loc) =>
              `<option value="${esc(loc.slug)}"${loc.slug === activeSlug ? " selected" : ""} data-low="${esc(loc.pricing?.hourlyLow ?? pricing.hourlyLow)}" data-high="${esc(loc.pricing?.hourlyHigh ?? pricing.hourlyHigh)}">${esc(loc.name)}</option>`,
          )
          .join("");

  const defaultLocationSlug = activeSlug || region?.slug || "uk";

  const widgetConfig = {
    tenantId,
    calculatorType: site.calculatorType || "office-cleaning",
    apiEndpoint: "/api/leadgen/enquiry",
    hourlyLow: Number(pricing.hourlyLow) || 20,
    hourlyHigh: Number(pricing.hourlyHigh) || 26,
    defaultLocationSlug,
    consentText,
  };

  return `
    <div class="lg-calc-shell${compact ? " lg-calc-compact" : ""}" data-lg-calc='${esc(JSON.stringify(widgetConfig))}'>
      <div class="lg-calc-grid">
        <div class="lg-card lg-calc-inputs">
          <div class="lg-eyebrow">Commercial B2B Cost Estimator</div>
          <h2 class="lg-calc-title">${esc(activeAreaName)} Office Cleaning Calculator</h2>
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

            <div class="lg-field">
              <label for="lg-size-mode">Measure office by</label>
              <select id="lg-size-mode" name="sizeMode">
                <option value="sqft" selected>Floor area (sq ft)</option>
                <option value="desks">Number of desks / workstations</option>
              </select>
            </div>

            <div class="lg-field" data-size-panel="sqft">
              <label for="lg-sqft">Approx. floor area (sq ft)</label>
              <input id="lg-sqft" name="sqFt" type="number" min="400" max="150000" step="100" value="2500" inputmode="numeric" />
            </div>

            <div class="lg-field" data-size-panel="desks" hidden>
              <label for="lg-desks">Approx. number of desks</label>
              <input id="lg-desks" name="desks" type="number" min="4" max="1500" step="1" value="25" inputmode="numeric" />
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
          </fieldset>
        </div>

        <div class="lg-card lg-calc-result-card">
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
          </div>

          <form class="lg-quote-form" data-lg-form novalidate>
            <div class="lg-step-bar" aria-label="Quote request progress">
              <span class="is-active" data-step-dot="1">1. Scope</span>
              <span data-step-dot="2">2. Timing</span>
              <span data-step-dot="3">3. Company</span>
            </div>

            <div class="lg-step" data-step="1">
              <h3 class="lg-form-heading">Get up to 3 like-for-like local quotes</h3>
              <div class="lg-field">
                <label for="lg-postcode">Office postcode <span aria-hidden="true">*</span></label>
                <input id="lg-postcode" name="postcode" type="text" placeholder="e.g. RG1 3EU" autocomplete="postal-code" required />
              </div>
              <button type="button" class="lg-btn lg-btn-primary lg-btn-block" data-next-step="2">Continue to timing →</button>
            </div>

            <div class="lg-step" data-step="2" hidden>
              <div class="lg-field">
                <label for="lg-timeframe">When do you want cleaning to start?</label>
                <select id="lg-timeframe" name="timeframe">
                  <option value="asap">As soon as possible (within 14 days)</option>
                  <option value="within-30-days" selected>Within 30 days</option>
                  <option value="1-3-months">1–3 months (contract renewal / TUPE)</option>
                  <option value="budgeting">Budgeting / tender research</option>
                </select>
              </div>
              <div class="lg-field">
                <label for="lg-notes">Access, TUPE or special requirements (optional)</label>
                <textarea id="lg-notes" name="notes" rows="3" placeholder="e.g. Currently have 2 cleaners under TUPE, alarm code entry after 6pm, 3rd floor lift access"></textarea>
              </div>
              <div class="lg-btn-row">
                <button type="button" class="lg-btn lg-btn-ghost" data-prev-step="1">← Back</button>
                <button type="button" class="lg-btn lg-btn-primary" data-next-step="3">Continue to contact →</button>
              </div>
            </div>

            <div class="lg-step" data-step="3" hidden>
              <div class="lg-field">
                <label for="lg-company">Company / organisation name <span aria-hidden="true">*</span></label>
                <input id="lg-company" name="companyName" type="text" autocomplete="organization" required />
              </div>
              <div class="lg-field">
                <label for="lg-name">Your name <span aria-hidden="true">*</span></label>
                <input id="lg-name" name="contactName" type="text" autocomplete="name" required />
              </div>
              <div class="lg-field">
                <label for="lg-email">Work email <span aria-hidden="true">*</span></label>
                <input id="lg-email" name="email" type="email" autocomplete="email" placeholder="name@company.co.uk" required />
              </div>
              <div class="lg-field">
                <label for="lg-phone">UK phone number <span aria-hidden="true">*</span></label>
                <input id="lg-phone" name="phone" type="tel" autocomplete="tel" placeholder="0118 ... or 07..." required />
              </div>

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
                <button type="submit" class="lg-btn lg-btn-primary" data-lg-submit>Request up to 3 quotes</button>
              </div>
            </div>

            <p class="lg-form-status" data-lg-status role="status" aria-live="polite"></p>
          </form>
        </div>
      </div>
    </div>`;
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
  extraScripts = [],
}) {
  const canonicalUrl = `${origin}${canonicalPath}`;
  const brand = site.brandName || "CleanDesk UK";
  const brandMark = site.brandMark || "CD";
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
    ${noindex ? '<meta name="robots" content="noindex, nofollow" />' : '<meta name="robots" content="index, follow" />'}
    <meta property="og:site_name" content="${esc(brand)}" />
    <meta property="og:title" content="${esc(title)}" />
    <meta property="og:description" content="${esc(description)}" />
    <meta property="og:url" content="${esc(canonicalUrl)}" />
    <meta property="og:type" content="website" />
    <meta property="og:locale" content="en_GB" />
    <meta name="twitter:card" content="summary" />
    <meta name="twitter:title" content="${esc(title)}" />
    <meta name="twitter:description" content="${esc(description)}" />
    <link rel="icon" type="image/svg+xml" href="data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 32 32'%3E%3Crect width='32' height='32' rx='6' fill='%230f2744'/%3E%3Ctext x='16' y='21' text-anchor='middle' font-family='system-ui,sans-serif' font-size='14' font-weight='700' fill='%23ffffff'%3ECD%3C/text%3E%3C/svg%3E" />
    <link rel="stylesheet" href="/leadgen-chassis/styles.css" />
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
          <a href="${esc(joinPrefix(basePath, "/areas/"))}">UK Areas</a>
          <a href="${esc(joinPrefix(basePath, "/guides/"))}">Guides &amp; Pricing</a>
          <a class="lg-btn lg-btn-primary lg-btn-sm" href="${esc(joinPrefix(basePath, "/calculator/"))}">Get 3 B2B Quotes</a>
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
          <p class="lg-small">${esc(site.independenceNotice || `${brand} is an independent B2B pricing benchmark and quote-matching service. We are not a cleaning contractor; we match commercial enquiries with up to 3 vetted local specialists.`)}</p>
        </div>
        <div>
          <h3>Tools &amp; Resources</h3>
          <ul>
            <li><a href="${esc(joinPrefix(basePath, "/calculator/"))}">Office Cleaning Cost Calculator</a></li>
            <li><a href="${esc(joinPrefix(basePath, "/areas/"))}">UK Business Hubs</a></li>
            <li><a href="${esc(joinPrefix(basePath, "/guides/"))}">B2B Cleaning Guides</a></li>
          </ul>
        </div>
        <div>
          <h3>Compliance &amp; Legal</h3>
          <ul>
            <li><a href="${esc(joinPrefix(basePath, "/privacy/"))}">Privacy Policy &amp; GDPR</a></li>
            <li><a href="${esc(joinPrefix(basePath, "/terms/"))}">Terms of Use</a></li>
          </ul>
          <p class="lg-small">Enquiries: <a href="mailto:${esc(site.contactEmail || "enquiries@cleandeskuk.co.uk")}">${esc(site.contactEmail || "enquiries@cleandeskuk.co.uk")}</a></p>
        </div>
      </div>
    </footer>
    ${scriptsHtml}
  </body>
</html>`;
}

export function renderLeadgenHome({ pack, basePath, origin }) {
  const { site, locations, guides } = pack;
  const areaCards = locations
    .map(
      (loc) => `
      <a class="lg-card lg-area-card" href="${esc(joinPrefix(basePath, `/areas/${loc.slug}/`))}">
        <div class="lg-area-card-top">
          <h3>${esc(loc.name)}</h3>
          <span class="lg-badge">£${esc(loc.pricing.hourlyLow)}–£${esc(loc.pricing.hourlyHigh)}/hr</span>
        </div>
        <p class="lg-small lg-muted">${esc(loc.postcodes.join(", "))} · ${esc(loc.businessParks.slice(0, 2).join(", "))}</p>
        <p>${esc(loc.cardSummary)}</p>
        <span class="lg-link-arrow">View ${esc(loc.name)} rates &amp; quotes →</span>
      </a>`,
    )
    .join("");

  const guideCards = guides
    .slice(0, 5)
    .map(
      (g) => `
      <a class="lg-card lg-guide-card" href="${esc(joinPrefix(basePath, `/guides/${g.slug}/`))}">
        <div class="lg-eyebrow">${esc(g.category || "B2B Guide")}</div>
        <h3>${esc(g.title)}</h3>
        <p class="lg-muted">${esc(g.summary)}</p>
        <span class="lg-link-arrow">Read guide (${esc(g.readMinutes || 5)} min) →</span>
      </a>`,
    )
    .join("");

  const faq = renderFaqSection(
    site.homeFaqs || [],
    "Commercial office cleaning FAQs",
  );

  const bodyHtml = `
    <section class="lg-hero">
      <div class="lg-container">
        <div class="lg-eyebrow">${esc(site.heroEyebrow || "South East England · Commercial B2B Only")}</div>
        <h1>${esc(site.heroTitle)}</h1>
        <p class="lg-hero-dek">${esc(site.heroSubtitle)}</p>
        <div class="lg-trust-pills">
          ${(site.trustPoints || [])
            .map((pt) => `<span>${esc(pt)}</span>`)
            .join("")}
        </div>
      </div>
    </section>

    <section class="lg-section lg-section-tight" id="calculator">
      <div class="lg-container">
        ${renderCalculatorWidget({ site, location: null, basePath, locations, regions: pack.regions })}
      </div>
    </section>

    <section class="lg-section lg-section-alt">
      <div class="lg-container">
        <h2>How ${esc(site.brandName)} works</h2>
        <div class="lg-steps-grid">
          <div class="lg-card">
            <span class="lg-step-num">1</span>
            <h3>Benchmark your monthly cost first</h3>
            <p>Use our UK commercial calculator to see realistic monthly and annual contract ranges before you speak to anyone.</p>
          </div>
          <div class="lg-card">
            <span class="lg-step-num">2</span>
            <h3>Share your office spec once</h3>
            <p>Confirm your postcode, cleaning frequency, washroom count, and any TUPE or out-of-hours access requirements in under two minutes.</p>
          </div>
          <div class="lg-card">
            <span class="lg-step-num">3</span>
            <h3>Compare up to 3 vetted local contractors</h3>
            <p>With your explicit GDPR consent, we match your brief to up to 3 commercial cleaning specialists covering your business park — zero domestic agencies, zero obligation.</p>
          </div>
        </div>
      </div>
    </section>

    <section class="lg-section">
      <div class="lg-container">
        <div class="lg-section-head">
          <div>
            <h2>Live UK business hubs — South East England</h2>
            <p class="lg-muted">Wave 1 covers 10 distinct South East commercial centres with local hourly benchmarks, named business parks, and vetted B2B contractors. More UK regions join next on the same platform.</p>
          </div>
          <a class="lg-btn lg-btn-ghost" href="${esc(joinPrefix(basePath, pack.liveRegions?.[0] ? `/${pack.liveRegions[0].slug}/` : "/areas/"))}">Explore South East hub →</a>
        </div>
        <div class="lg-grid-3">${areaCards}</div>
      </div>
    </section>

    <section class="lg-section lg-section-alt">
      <div class="lg-container">
        <div class="lg-section-head">
          <div>
            <h2>Office manager pricing &amp; compliance guides</h2>
            <p class="lg-muted">Practical UK guidance on 2026/27 contract rates, TUPE transfers, COSHH compliance, and hybrid cleaning schedules.</p>
          </div>
          <a class="lg-btn lg-btn-ghost" href="${esc(joinPrefix(basePath, "/guides/"))}">All guides →</a>
        </div>
        <div class="lg-grid-3">${guideCards}</div>
      </div>
    </section>

    ${faq.html}`;

  const serviceSchema = {
    "@context": "https://schema.org",
    "@type": "Service",
    name: site.serviceName || "Commercial Office Cleaning Quote Comparison",
    serviceType: "Commercial Office Cleaning Lead Matching",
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
    title: site.homeTitle,
    description: site.metaDescription,
    bodyHtml,
    jsonLd: [serviceSchema, faq.schema],
  });
}

export function renderLeadgenCalculatorPage({ pack, basePath, origin }) {
  const { site, locations } = pack;
  const crumbs = renderBreadcrumbs(
    [
      { label: "Home", path: "/" },
      { label: "Office Cleaning Cost Calculator", path: "/calculator/" },
    ],
    { basePath, origin },
  );

  const bodyHtml = `
    <section class="lg-subhero">
      <div class="lg-container">
        ${crumbs.html}
        <h1>Commercial Office Cleaning Cost Calculator (UK)</h1>
        <p class="lg-hero-dek">Estimate monthly and annual contract costs by square footage or desk count, cleaning frequency, washrooms, and regional UK labour bands.</p>
      </div>
    </section>
    <section class="lg-section lg-section-tight">
      <div class="lg-container">
        ${renderCalculatorWidget({ site, location: null, basePath, locations, regions: pack.regions })}
      </div>
    </section>
    <section class="lg-section lg-section-alt">
      <div class="lg-container lg-prose">
        <h2>How the UK office cleaning benchmark works</h2>
        <p>Commercial cleaning contracts across UK regional business hubs are priced primarily on cleaner-hours per visit multiplied by visits per year (52 weeks ÷ 12 months), adjusted for local Living Wage &amp; employer NI costs, out-of-hours key-holding, and specialist hygiene standards (such as medical clinics or CQC-regulated rooms).</p>
        <ul>
          <li><strong>Typical productivity:</strong> 1,250–1,650 sq ft per cleaner-hour for standard open-plan offices, plus dedicated time for washrooms and kitchen/breakout areas.</li>
          <li><strong>2026/27 regional hourly range:</strong> £19.50–£28.00 per cleaner-hour + VAT across Wave 1 South East hubs depending on town, shift pattern, and supervision level.</li>
          <li><strong>Strict B2B focus:</strong> Domestic house cleaning and residential end-of-tenancy requests are filtered out so commercial contractors receive genuine workplace briefs.</li>
        </ul>
      </div>
    </section>`;

  const appSchema = {
    "@context": "https://schema.org",
    "@type": "WebApplication",
    name: `${site.brandName} Commercial Office Cleaning Cost Calculator`,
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
    title: `Commercial Office Cleaning Cost Calculator (UK) | ${site.brandName}`,
    description:
      "Calculate realistic monthly and annual UK B2B office cleaning costs by sq ft, desk count, visits per week, and washrooms.",
    bodyHtml,
    jsonLd: [crumbs.schema, appSchema],
  });
}

export function renderLeadgenAreasIndex({ pack, basePath, origin }) {
  const { site, locations, liveRegions = [], plannedRegions = [] } = pack;
  const crumbs = renderBreadcrumbs(
    [
      { label: "Home", path: "/" },
      { label: "UK Areas", path: "/areas/" },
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
          <span class="lg-badge">£${esc(loc.pricing.hourlyLow)}–£${esc(loc.pricing.hourlyHigh)}/hr</span>
        </div>
        <p class="lg-small lg-muted">${esc(loc.county)} · ${esc(loc.postcodes.join(", "))}</p>
        <p>${esc(loc.cardSummary)}</p>
        <p class="lg-small"><strong>Key hubs:</strong> ${esc(loc.businessParks.join(", "))}</p>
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
        <h1>UK Commercial Office Cleaning Hubs</h1>
        <p class="lg-hero-dek">Select your UK region and town for local hourly rates, named business park coverage, access notes, and vetted commercial cleaning quotes.</p>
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
    title: `UK Commercial Office Cleaning Areas & Local Rates | ${site.brandName}`,
    description:
      "Compare UK commercial office cleaning rates across our live regional hubs — starting with 10 distinct South East England business centres.",
    bodyHtml,
    jsonLd: [crumbs.schema],
  });
}

export function renderLeadgenRegionPage({ pack, region, basePath, origin }) {
  const { site, locationsByRegion } = pack;
  const regionLocations =
    locationsByRegion?.get(String(region.slug || "").toLowerCase()) || [];

  const crumbs = renderBreadcrumbs(
    [
      { label: "Home", path: "/" },
      { label: "UK Areas", path: "/areas/" },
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
          <span class="lg-badge">£${esc(loc.pricing.hourlyLow)}–£${esc(loc.pricing.hourlyHigh)}/hr</span>
        </div>
        <p class="lg-small lg-muted">${esc(loc.county)} · ${esc(loc.postcodes.join(", "))}</p>
        <p>${esc(loc.cardSummary)}</p>
        <p class="lg-small"><strong>Key hubs:</strong> ${esc(loc.businessParks.join(", "))}</p>
        <span class="lg-link-arrow">Explore ${esc(loc.name)} benchmarks →</span>
      </a>`,
    )
    .join("");

  const bodyHtml = `
    <section class="lg-subhero">
      <div class="lg-container">
        ${crumbs.html}
        <div class="lg-eyebrow">${esc(region.name)} · ${regionLocations.length} Commercial Hubs · £${esc(region.hourlyLow ?? site.defaultPricing?.hourlyLow ?? 20)}–£${esc(region.hourlyHigh ?? site.defaultPricing?.hourlyHigh ?? 27)}/hr</div>
        <h1>Commercial Office Cleaning in ${esc(region.name)}</h1>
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
    name: `Commercial Office Cleaning Quote Comparison — ${region.name}`,
    serviceType: "Commercial Office Cleaning Lead Matching",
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
    title:
      region.seoTitle ||
      `Commercial Office Cleaning ${region.name} | ${site.brandName}`,
    description:
      region.seoDescription ||
      `Compare commercial office cleaning rates across ${region.name} business hubs.`,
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
  const regionObj = location.region
    ? pack.regionMap?.get(String(location.region).toLowerCase())
    : null;
  const crumbItems = [
    { label: "Home", path: "/" },
    { label: "UK Areas", path: "/areas/" },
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
    `Office cleaning FAQs in ${location.name}`,
  );

  const pricingRows = (location.exampleContracts || [])
    .map(
      (row) => `
      <tr>
        <td>${esc(row.profile)}</td>
        <td>${esc(row.frequency)}</td>
        <td><strong>${esc(row.monthlyRange)}</strong></td>
      </tr>`,
    )
    .join("");

  const bodyHtml = `
    <section class="lg-subhero">
      <div class="lg-container">
        ${crumbs.html}
        <div class="lg-eyebrow">${esc(location.county)} · ${esc(location.postcodes.join(" · "))}</div>
        <h1>Commercial Office Cleaning in ${esc(location.name)}</h1>
        <p class="lg-hero-dek">${esc(location.heroSummary)}</p>
        <div class="lg-trust-pills">
          <span>Local benchmark: £${esc(location.pricing.hourlyLow)}–£${esc(location.pricing.hourlyHigh)}/cleaner-hr</span>
          <span>Strict B2B commercial quotes</span>
          <span>Up to 3 vetted local firms</span>
        </div>
      </div>
    </section>

    <section class="lg-section lg-section-tight" id="calculator">
      <div class="lg-container">
        ${renderCalculatorWidget({ site, location, basePath, locations })}
      </div>
    </section>

    <section class="lg-section lg-section-alt">
      <div class="lg-container lg-two-col">
        <div class="lg-prose">
          <h2>Local commercial landscape in ${esc(location.name)}</h2>
          <p>${esc(location.localOverview)}</p>
          <h3>Business parks &amp; commercial districts covered</h3>
          <ul class="lg-tag-list">
            ${location.businessParks.map((bp) => `<li>${esc(bp)}</li>`).join("")}
          </ul>
          <h3>Access, shift timing &amp; local contractor notes</h3>
          <p>${esc(location.accessNotes)}</p>
        </div>

        <div>
          <div class="lg-card">
            <h2>Typical ${esc(location.name)} office cleaning prices</h2>
            <p class="lg-small lg-muted">Indicative 2026/27 monthly contract bands (+ VAT) for standard commercial offices in ${esc(location.postcodes.join(", "))}.</p>
            <div class="lg-table-wrap">
              <table class="lg-table">
                <thead>
                  <tr><th>Office profile</th><th>Schedule</th><th>Est. monthly</th></tr>
                </thead>
                <tbody>${pricingRows}</tbody>
              </table>
            </div>
            <h3>Key sectors in ${esc(location.name)}</h3>
            <p class="lg-small">${esc(location.sectorMix)}</p>
          </div>
        </div>
      </div>
    </section>

    ${faq.html}

    <section class="lg-section lg-section-alt">
      <div class="lg-container lg-two-col">
        <div>
          <h2>Nearby South East hubs</h2>
          <div class="lg-link-chips">
            ${nearbyLocations
              .map(
                (n) =>
                  `<a class="lg-chip-link" href="${esc(joinPrefix(basePath, `/areas/${n.slug}/`))}">${esc(n.name)} Office Cleaning →</a>`,
              )
              .join("")}
          </div>
        </div>
        <div>
          <h2>Helpful B2B cleaning guides</h2>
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
    name: `Commercial Office Cleaning Quotes in ${location.name}`,
    serviceType: "Commercial Office Cleaning",
    description: location.metaDescription,
    areaServed: {
      "@type": "City",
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
    title: `Commercial Office Cleaning ${location.name} — 2026/27 Costs & Quotes | ${site.brandName}`,
    description: location.metaDescription,
    bodyHtml,
    jsonLd: [crumbs.schema, serviceSchema, faq.schema],
  });
}

export function renderLeadgenGuidesIndex({ pack, basePath, origin }) {
  const { site, guides } = pack;
  const crumbs = renderBreadcrumbs(
    [
      { label: "Home", path: "/" },
      { label: "Guides & Pricing", path: "/guides/" },
    ],
    { basePath, origin },
  );

  const cards = guides
    .map(
      (g) => `
      <a class="lg-card lg-guide-card" href="${esc(joinPrefix(basePath, `/guides/${g.slug}/`))}">
        <div class="lg-eyebrow">${esc(g.category || "B2B Guide")} · ${esc(g.readMinutes || 5)} min read</div>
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
        <h1>Commercial Office Cleaning Guides &amp; UK Benchmarks</h1>
        <p class="lg-hero-dek">Straightforward B2B guidance for office and facilities managers in South East England — pricing breakdowns, TUPE transfers, COSHH compliance, and tender specs.</p>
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
    title: `Commercial Office Cleaning Guides & Cost Benchmarks | ${site.brandName}`,
    description:
      "Practical B2B guides to office cleaning costs, TUPE contractor switches, COSHH compliance, and hybrid schedules across South East England.",
    bodyHtml,
    jsonLd: [crumbs.schema],
  });
}

export function renderLeadgenGuidePage({ pack, guide, basePath, origin }) {
  const { site, locations, guides } = pack;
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
        ${(s.paragraphs || []).map((p) => `<p>${esc(p)}</p>`).join("")}
        ${
          Array.isArray(s.bullets) && s.bullets.length
            ? `<ul>${s.bullets.map((b) => `<li>${esc(b)}</li>`).join("")}</ul>`
            : ""
        }
      </section>`,
    )
    .join("");

  const faq = renderFaqSection(guide.faqs || [], "Key questions");
  const relatedGuides = guides.filter((g) => g.slug !== guide.slug).slice(0, 3);

  const bodyHtml = `
    <article>
      <section class="lg-subhero">
        <div class="lg-container">
          ${crumbs.html}
          <div class="lg-eyebrow">${esc(guide.category || "B2B Guide")} · Updated ${esc(guide.updatedAt || site.updatedAt || "2026-12-12")} · ${esc(guide.readMinutes || 5)} min read</div>
          <h1>${esc(guide.title)}</h1>
          <p class="lg-hero-dek">${esc(guide.summary)}</p>
        </div>
      </section>

      <section class="lg-section">
        <div class="lg-container lg-prose">
          ${sectionsHtml}
          <div class="lg-cta-band">
            <div>
              <h2>Benchmark your own office cleaning contract</h2>
              <p class="lg-muted">Get an instant South East monthly estimate and compare up to 3 vetted local commercial contractors.</p>
            </div>
            <a class="lg-btn lg-btn-primary" href="${esc(joinPrefix(basePath, "/calculator/"))}">Open Cost Calculator →</a>
          </div>
        </div>
      </section>

      ${faq.html}

      <section class="lg-section lg-section-alt">
        <div class="lg-container lg-two-col">
          <div>
            <h2>More office cleaning guides</h2>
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
            <h2>Local South East pricing hubs</h2>
            <div class="lg-link-chips">
              ${locations
                .slice(0, 6)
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
    dateModified: guide.updatedAt || site.updatedAt || "2026-12-12",
    datePublished: guide.updatedAt || site.updatedAt || "2026-12-12",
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
  const email = site.contactEmail || "enquiries@cleandeskuk.co.uk";

  const crumbs = renderBreadcrumbs(
    [
      { label: "Home", path: "/" },
      { label: pageTitle, path: canonicalPath },
    ],
    { basePath, origin },
  );

  const content = isPrivacy
    ? `
      <h2>Who we are</h2>
      <p>${esc(site.brandName)} is an independent UK B2B pricing benchmark and quote-matching service for commercial offices in South East England. We are not a cleaning contractor.</p>
      <h2>What data we collect</h2>
      <p>When you submit a quote request, we collect your company name, contact name, work email, UK phone number, office postcode, cleaning specification from the calculator, and the exact timestamp and wording of your GDPR consent.</p>
      <h2>Lawful basis &amp; how we share your enquiry</h2>
      <p>We process and share your enquiry strictly on the basis of your explicit consent (UK GDPR Article 6(1)(a)). Your enquiry is shared with up to 3 vetted local commercial cleaning contractors covering your area solely so they can provide like-for-like quotes. We never sell your details to data brokers or unrelated marketing lists.</p>
      <h2>Retention &amp; your rights</h2>
      <p>Enquiry records are retained for up to 24 months for partner matching, audit, and billing reconciliation, after which they are deleted or anonymised. Under UK GDPR you may request access, correction, or erasure of your data at any time by emailing <a href="mailto:${esc(email)}">${esc(email)}</a>. You also have the right to complain to the UK Information Commissioner's Office (ICO).</p>`
    : `
      <h2>Independent comparison &amp; quote-matching service</h2>
      <p>${esc(site.brandName)} provides indicative commercial cleaning cost calculators, regional pricing guides, and introductions to independent local commercial cleaning contractors. We do not perform cleaning services ourselves and are not party to any contract agreed between you and a specialist.</p>
      <h2>Indicative estimates only</h2>
      <p>All monthly and hourly estimates generated by our calculator are guide ranges based on typical South East UK commercial rates. Final pricing is always subject to an on-site survey, formal specification, TUPE assessment, and written quotation from the contractor.</p>
      <h2>Commercial B2B enquiries only</h2>
      <p>This website is intended solely for UK businesses, office managers, facilities managers, and commercial premises. Domestic residential cleaning enquiries are not supported.</p>
      <h2>Contact</h2>
      <p>For questions about these terms or partner listings, email <a href="mailto:${esc(email)}">${esc(email)}</a>.</p>`;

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

export function renderLeadgenDeskPage({ pack, basePath, origin }) {
  const { site, locations } = pack;
  const tenantId = site.tenantId || site.slug;
  const deskConfig = {
    tenantId,
    brandName: site.brandName,
    locations: locations.map((l) => ({ slug: l.slug, name: l.name })),
  };

  const bodyHtml = `
    <section class="lg-subhero">
      <div class="lg-container">
        <div class="lg-eyebrow">Protected Owner Workspace</div>
        <h1>${esc(site.brandName)} — Lead Desk</h1>
        <p class="lg-hero-dek">Review scored B2B enquiries, manage local commercial partners per town, forward leads in one click, and track billing.</p>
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
