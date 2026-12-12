import { describe, it, expect } from "vitest";
import http from "node:http";
import express from "express";
import {
  loadLeadgenSite,
  buildLeadgenSitemapPaths,
  validateLocationUniqueness,
  getLeadgenSlug,
  isEnquiryInLiveRegion,
  getLiveGuides,
  getScheduledGuides,
  isGuideLive,
} from "../src/leadgen-config.js";
import { runLeadgenCalculator } from "../src/leadgen-calculator.js";
import {
  validateLeadgenEnquiry,
  isBusinessEmail,
  formatOwnerAlertEmail,
  formatPartnerForwardEmail,
} from "../src/leadgen-scoring.js";
import {
  renderLeadgenHome,
  renderLeadgenCalculatorPage,
  renderLeadgenRegionPage,
  renderLeadgenLocationPage,
  renderLeadgenGuidesIndex,
  renderLeadgenGuidePage,
  renderLeadgenDeskPage,
} from "../src/leadgen-render.js";
import { isPrivateStaticPath } from "../src/static-guard.js";
import {
  resolveTenantFromRequest,
  isDedicatedStorefrontHost,
} from "../server/tenancy.js";
import { canonicalHostRedirect } from "../server/middleware.js";
import {
  createLeadgenRouter,
  validateLeadgenForward,
} from "../server/leadgen.js";
import { createSeoRouter } from "../server/seo.js";

const ROOT = process.cwd();

async function withServer(app, fn) {
  const server = app.listen(0);
  await new Promise((r) => server.once("listening", r));
  const { port } = server.address();
  const request = (reqPath, { host } = {}) =>
    new Promise((resolve, reject) => {
      const req = http.request(
        {
          hostname: "127.0.0.1",
          port,
          path: reqPath,
          method: "GET",
          headers: host ? { Host: host } : {},
        },
        (res) => {
          let body = "";
          res.setEncoding("utf8");
          res.on("data", (chunk) => {
            body += chunk;
          });
          res.on("end", () =>
            resolve({
              status: res.statusCode,
              headers: res.headers,
              body,
            }),
          );
        },
      );
      req.on("error", reject);
      req.end();
    });
  try {
    return await fn(request);
  } finally {
    await new Promise((r) => server.close(r));
  }
}

describe("leadgen config & anti-doorway validation (Hub #1)", () => {
  it("loads cleandeskuk with 1 live region, 4 planned regions, 10 distinct South East hubs, 5 Day-1 live guides and 5 scheduled 2027 guides", () => {
    const dayOne = new Date("2026-12-15T12:00:00Z");
    const pack = loadLeadgenSite(ROOT, "cleandeskuk");
    expect(pack).toBeTruthy();
    expect(pack.site.brandName).toBe("CleanDesk UK");
    expect(pack.liveRegions.map((r) => r.slug)).toEqual(["south-east"]);
    expect(pack.plannedRegions.map((r) => r.slug)).toEqual([
      "south-west",
      "east-of-england",
      "midlands",
      "north-west-yorkshire",
    ]);
    expect(pack.locations).toHaveLength(10);
    expect(pack.guides).toHaveLength(10);
    expect(getLiveGuides(pack.guides, dayOne)).toHaveLength(5);
    expect(getScheduledGuides(pack.guides, dayOne)).toHaveLength(5);

    const check = validateLocationUniqueness(pack.locations, pack.regions);
    expect(check.errors).toEqual([]);
    expect(check.ok).toBe(true);

    const sitemap = buildLeadgenSitemapPaths(pack, dayOne);
    // /, /calculator/, /areas/, /guides/, 1 live region (/south-east/), 10 areas, 5 Day-1 live guides, /privacy/, /terms/ = 22
    expect(sitemap).toHaveLength(22);
    expect(sitemap.some((u) => u.path === "/south-east/")).toBe(true);
    expect(sitemap.some((u) => u.path === "/south-west/")).toBe(false);
    expect(sitemap.some((u) => u.path === "/midlands/")).toBe(false);
    expect(sitemap.some((u) => u.path === "/areas/reading/")).toBe(true);
    expect(sitemap.some((u) => u.path === "/areas/southampton/")).toBe(true);
    expect(sitemap.some((u) => u.path === "/desk/")).toBe(false);
  });

  it("blocks raw leadgen-sites JSON files in static guard", () => {
    expect(isPrivateStaticPath("/leadgen-sites/cleandeskuk/site.json")).toBe(
      true,
    );
    expect(isPrivateStaticPath("/leadgen-chassis/styles.css")).toBe(false);
  });
});

describe("leadgen calculator (strict B2B)", () => {
  it("calculates realistic monthly/annual commercial estimates", () => {
    const res = runLeadgenCalculator(
      "office-cleaning",
      {
        premisesType: "office",
        sizeMode: "sqft",
        sqFt: 3000,
        visitsPerWeek: 5,
        washrooms: 3,
        kitchens: 1,
        outOfHours: true,
        addons: ["consumables"],
      },
      { hourlyLow: 21.5, hourlyHigh: 28.0 },
    );
    expect(res.ok).toBe(true);
    expect(res.monthlyEstimate.low).toBeGreaterThan(800);
    expect(res.monthlyEstimate.high).toBeGreaterThan(res.monthlyEstimate.low);
    expect(res.annualEstimate.low).toBe(res.monthlyEstimate.low * 12);
  });

  it("blocks domestic / residential enquiries cleanly", () => {
    const res = runLeadgenCalculator("office-cleaning", {
      premisesType: "domestic",
      sqFt: 1200,
    });
    expect(res.ok).toBe(false);
    expect(res.blockedReason).toBe("domestic");
  });
});

describe("leadgen validation, scoring & email formatting", () => {
  const pack = loadLeadgenSite(ROOT, "cleandeskuk");
  const reading = pack.locationMap.get("reading");

  it("silently accepts honeypot spam without error", () => {
    const out = validateLeadgenEnquiry(
      { website_url: "https://spam.example" },
      { site: pack.site, location: reading },
    );
    expect(out.honeypot).toBe(true);
  });

  it("rejects missing GDPR consent and domestic premises", () => {
    const domestic = validateLeadgenEnquiry(
      { premisesType: "domestic" },
      { site: pack.site, location: reading },
    );
    expect(domestic.error).toMatch(/commercial/i);

    const noConsent = validateLeadgenEnquiry(
      {
        premisesType: "office",
        companyName: "Thames Tech Ltd",
        contactName: "Sarah Patel",
        email: "sarah@thamestech.co.uk",
        phone: "0118 496 0123",
        postcode: "RG1 3EU",
        gdprConsent: false,
      },
      { site: pack.site, location: reading },
    );
    expect(noConsent.error).toMatch(/consent/i);
  });

  it("scores B2B work-email urgent enquiries higher than freemail budgeting enquiries", () => {
    expect(isBusinessEmail("ops@thamestech.co.uk")).toBe(true);
    expect(isBusinessEmail("someone@gmail.com")).toBe(false);

    const strong = validateLeadgenEnquiry(
      {
        premisesType: "office",
        companyName: "Thames Tech Ltd",
        contactName: "Sarah Patel",
        email: "sarah@thamestech.co.uk",
        phone: "0118 496 0123",
        postcode: "rg13eu",
        timeframe: "asap",
        notes: "Currently 2 cleaners on TUPE, evening access after 18:00.",
        gdprConsent: true,
        calculator: { sqFt: 5000, visitsPerWeek: 5, washrooms: 4, kitchens: 2 },
      },
      { site: pack.site, location: reading },
    );
    expect(strong.ok).toBe(true);
    expect(strong.enquiry.postcode).toBe("RG1 3EU");
    expect(strong.enquiry.lead_score).toBeGreaterThanOrEqual(85);

    const alert = formatOwnerAlertEmail({
      site: pack.site,
      enquiry: strong.enquiry,
      deskUrl: "https://cleandeskuk.co.uk/desk/",
    });
    expect(alert.subject).toContain("RG1 3EU");
    expect(alert.body).toContain("Thames Tech Ltd");

    const fwd = formatPartnerForwardEmail({
      site: pack.site,
      enquiry: strong.enquiry,
      partner: { company_name: "Berkshire Clean Co", contact_name: "Mark" },
    });
    expect(fwd.subject).toContain("RG1 3EU");
    expect(fwd.body).toContain("Sarah Patel");
  });
});

describe("SSR SEO rendering & multi-tenant isolation", () => {
  const pack = loadLeadgenSite(ROOT, "cleandeskuk");

  it("renders SSR canonical, OG, and JSON-LD on home, calculator, region, location, guide, and noindex on desk", () => {
    const home = renderLeadgenHome({
      pack,
      basePath: "",
      origin: "https://cleandeskuk.co.uk",
    });
    expect(home).toContain(
      '<link rel="canonical" href="https://cleandeskuk.co.uk/" />',
    );
    expect(home).toContain("CleanDesk UK");
    expect(home).toContain('"@type":"Service"');
    expect(home).toContain('"@type":"FAQPage"');

    const calc = renderLeadgenCalculatorPage({
      pack,
      basePath: "",
      origin: "https://cleandeskuk.co.uk",
    });
    expect(calc).toContain('"@type":"WebApplication"');

    const regionHtml = renderLeadgenRegionPage({
      pack,
      region: pack.regionMap.get("south-east"),
      basePath: "",
      origin: "https://cleandeskuk.co.uk",
    });
    expect(regionHtml).toContain("South East England");
    expect(regionHtml).toContain(
      '<link rel="canonical" href="https://cleandeskuk.co.uk/south-east/" />',
    );

    const loc = renderLeadgenLocationPage({
      pack,
      location: pack.locationMap.get("reading"),
      basePath: "",
      origin: "https://cleandeskuk.co.uk",
    });
    expect(loc).toContain("Thames Valley Park");
    expect(loc).toContain("/south-east/");
    expect(loc).toContain(
      '<option value="uk" data-low="20.5" data-high="27">Other UK commercial location</option>',
    );
    expect(loc).toContain(
      '<link rel="canonical" href="https://cleandeskuk.co.uk/areas/reading/" />',
    );

    const guide = renderLeadgenGuidePage({
      pack,
      guide: pack.guides[0],
      basePath: "",
      origin: "https://cleandeskuk.co.uk",
    });
    expect(guide).toContain('"@type":"Article"');

    const desk = renderLeadgenDeskPage({
      pack,
      basePath: "",
      origin: "https://cleandeskuk.co.uk",
    });
    expect(desk).toContain(
      '<meta name="robots" content="noindex, nofollow" />',
    );
  });

  it("keeps PawVigil, Station 9, Roxjaya, and CleanDesk UK strictly isolated by host", async () => {
    const pvTenant = resolveTenantFromRequest({
      headers: { host: "pawvigil.com" },
    });
    expect(pvTenant.tenant_id).toBe("default");
    expect(
      isDedicatedStorefrontHost(
        { headers: { host: "pawvigil.com" } },
        pvTenant,
      ),
    ).toBe(true);

    const localTenant = resolveTenantFromRequest({
      headers: { host: "localhost:3000" },
    });
    expect(localTenant.tenant_id).toBe("default");
    expect(
      isDedicatedStorefrontHost(
        { headers: { host: "localhost:3000" } },
        localTenant,
      ),
    ).toBe(false);

    const roxTenant = resolveTenantFromRequest({
      headers: { host: "roxjaya.com" },
    });
    expect(roxTenant.tenant_id).toBe("roxjaya");

    const lgTenant = resolveTenantFromRequest({
      headers: { host: "cleandeskuk.co.uk" },
    });
    expect(lgTenant.tenant_id).toBe("cleandeskuk");
    expect(lgTenant.vertical).toBe("leadgen");
    expect(getLeadgenSlug(lgTenant)).toBe("cleandeskuk");
    expect(
      isDedicatedStorefrontHost(
        { headers: { host: "cleandeskuk.co.uk" } },
        lgTenant,
      ),
    ).toBe(false);

    // Mount real middleware + leadgen + seo routers and verify HTTP responses
    const app = express();
    app.use(canonicalHostRedirect());
    app.use(createLeadgenRouter({}));
    app.use(createSeoRouter({ publicBaseUrl: "http://localhost:3000" }));
    app.get("/", (req, res) => {
      const t = resolveTenantFromRequest(req);
      if (t.tenant_id === "default") {
        return res.send(
          isDedicatedStorefrontHost(req, t) ? "PAWVIGIL_HOME" : "STATION9_HOME",
        );
      }
      return res.send(`OTHER:${t.tenant_id}`);
    });

    await withServer(app, async (get) => {
      const pv = await get("/", { host: "pawvigil.com" });
      expect(pv.body).toBe("PAWVIGIL_HOME");

      const s9 = await get("/", { host: "localhost:3000" });
      expect(s9.body).toBe("STATION9_HOME");

      const www = await get("/areas/reading/", {
        host: "www.cleandeskuk.co.uk",
      });
      expect(www.status).toBe(301);
      expect(www.headers.location).toBe(
        "http://cleandeskuk.co.uk/areas/reading/",
      );

      const lgHome = await get("/", { host: "cleandeskuk.co.uk" });
      expect(lgHome.status).toBe(200);
      expect(lgHome.body).toContain("CleanDesk UK");

      const liveRegion = await get("/south-east/", {
        host: "cleandeskuk.co.uk",
      });
      expect(liveRegion.status).toBe(200);
      expect(liveRegion.body).toContain("South East England");

      const plannedRegion = await get("/south-west/", {
        host: "cleandeskuk.co.uk",
      });
      expect(plannedRegion.status).toBe(404);

      const lgPreview = await get("/cleandeskuk/areas/reading/", {
        host: "localhost:3000",
      });
      expect(lgPreview.status).toBe(200);
      expect(lgPreview.body).toContain("Thames Valley Park");

      const sm = await get("/sitemap.xml", {
        host: "cleandeskuk.co.uk",
      });
      expect(sm.status).toBe(200);
      expect(sm.body).toContain("cleandeskuk.co.uk/south-east/");
      expect(sm.body).toContain("cleandeskuk.co.uk/areas/reading/");
      expect(sm.body).not.toContain("cleandeskuk.co.uk/south-west/");
      expect(sm.body).not.toContain("/shop.html");
      expect(sm.body).toMatch(/<\/loc><lastmod>[^<]+<\/lastmod><changefreq>/);

      const robots = await get("/robots.txt", {
        host: "cleandeskuk.co.uk",
      });
      expect(robots.body).toContain("Disallow: /desk");
    });
  });

  it("records authoritative GDPR wording and includes shift requirement in emails", () => {
    const pack = loadLeadgenSite(ROOT, "cleandeskuk");
    const checked = validateLeadgenEnquiry(
      {
        premisesType: "office",
        locationSlug: "reading",
        postcode: "RG1 3EU",
        companyName: "Thames Valley Tech Ltd",
        contactName: "Alex Patel",
        email: "alex@thamesvalleytech.co.uk",
        phone: "0118 900 1234",
        timeframe: "within-30-days",
        gdprConsent: true,
        consentText: "Tampered client consent wording",
        calculator: {
          sizeMode: "sqft",
          sqFt: 2500,
          visitsPerWeek: 5,
          washrooms: 2,
          kitchens: 1,
          outOfHours: true,
        },
      },
      { site: pack.site, location: pack.locationMap.get("reading") },
    );
    expect(checked.ok).toBe(true);
    expect(checked.enquiry.consent_text).toBe(pack.site.gdprConsentText);

    const ownerMail = formatOwnerAlertEmail({
      site: pack.site,
      enquiry: checked.enquiry,
    });
    expect(ownerMail.body).toContain(
      "Shift: Out-of-hours (early morning / evening)",
    );

    const partnerMail = formatPartnerForwardEmail({
      site: pack.site,
      enquiry: checked.enquiry,
      partner: { company_name: "Berkshire Commercial Clean" },
    });
    expect(partnerMail.body).toContain(
      "Shift: Out-of-hours (early morning / evening)",
    );
  });

  it("enforces partner coverage, active status, duplicate check, and 3-contractor consent cap", () => {
    const baseEnquiry = {
      id: "enq-1",
      location_slug: "reading",
      status: "new",
      forwarded_partners: [],
    };
    const readingPartner = {
      id: "p1",
      company_name: "Reading Clean",
      locations: ["reading", "basingstoke"],
      active: true,
    };
    const brightonPartner = {
      id: "p2",
      company_name: "Brighton Clean",
      locations: ["brighton"],
      active: true,
    };
    const inactivePartner = {
      id: "p3",
      company_name: "Paused Clean",
      locations: ["reading"],
      active: false,
    };

    expect(
      validateLeadgenForward({
        enquiry: baseEnquiry,
        partner: readingPartner,
      }).ok,
    ).toBe(true);

    const wrongArea = validateLeadgenForward({
      enquiry: baseEnquiry,
      partner: brightonPartner,
    });
    expect(wrongArea.ok).toBeUndefined();
    expect(wrongArea.status).toBe(400);

    const inactive = validateLeadgenForward({
      enquiry: baseEnquiry,
      partner: inactivePartner,
    });
    expect(inactive.status).toBe(400);

    const dup = validateLeadgenForward({
      enquiry: {
        ...baseEnquiry,
        forwarded_partners: [{ partner_id: "p1" }],
      },
      partner: readingPartner,
    });
    expect(dup.status).toBe(409);

    const legacyDup = validateLeadgenForward({
      enquiry: {
        ...baseEnquiry,
        partner_id: "p1",
        forwarded_partners: [],
      },
      partner: readingPartner,
    });
    expect(legacyDup.status).toBe(409);

    const overCap = validateLeadgenForward({
      enquiry: {
        ...baseEnquiry,
        forwarded_partners: [
          { partner_id: "a" },
          { partner_id: "b" },
          { partner_id: "c" },
        ],
      },
      partner: readingPartner,
    });
    expect(overCap.status).toBe(409);
  });

  it("supports a non-office homeowner hub (b2bOnly: false) and a second live region cleanly", () => {
    const homeownerSite = {
      slug: "septicsure",
      tenantId: "septicsure",
      brandName: "SepticSure UK",
      brandMark: "SS",
      calculatorType: "project-estimate",
      estimateUnit: "project",
      b2bOnly: false,
      serviceLabel: "Septic tank & sewage treatment upgrade",
      specialistLabel: "vetted local drainage & sewage treatment installers",
      gdprConsentText:
        "I agree to my enquiry being shared with up to 3 vetted local drainage installers to provide quotes.",
      defaultPricing: { projectLow: 5500, projectHigh: 12000 },
      homeTitle: "SepticSure UK | Septic Tank & Sewage Treatment Quotes",
      metaDescription: "UK septic tank upgrade costs and vetted local quotes.",
      heroTitle: "UK Septic Tank & Sewage Treatment Costs",
      heroSubtitle: "Compare compliant sewage treatment plant quotes.",
      regions: [
        {
          slug: "south-east",
          name: "South East England",
          status: "live",
          projectLow: 5500,
          projectHigh: 11500,
          summary: "Rural off-mains properties across the South East.",
        },
        {
          slug: "south-west",
          name: "South West England",
          status: "live",
          projectLow: 5800,
          projectHigh: 12500,
          summary:
            "High-density rural off-mains homes across Devon, Somerset & Cornwall.",
        },
      ],
      ui: {
        faviconBg: "#1b4332",
        navCtaLabel: "Get 3 Installer Quotes",
        areasNavLabel: "UK Areas",
        footerCalcLabel: "Septic Upgrade Cost Calculator",
        footerAreasLabel: "UK Coverage Areas",
        footerGuidesLabel: "Compliance & GBR Guides",
        calculatorEyebrow: "UK Project Cost Estimator",
        calculatorTitleSuffix: "Septic Cost Calculator",
        areasHeading: "UK Septic & Sewage Treatment Areas",
        areasDek:
          "Select your UK county for local soil and installer benchmarks.",
        regionHeadingPrefix: "Septic Tank Upgrades in",
      },
    };

    const homeownerLocations = [
      {
        slug: "winchester",
        name: "Winchester",
        county: "Hampshire",
        region: "south-east",
        postcodes: ["SO21", "SO22", "SO23"],
        pricing: { projectLow: 5800, projectHigh: 11800 },
        localHighlights: [
          "Chalk aquifer source protection zones",
          "Itchen Valley rural parishes",
          "Winchester Downs",
        ],
        localOverview:
          "Winchester and surrounding chalk-stream villages have strict Environment Agency General Binding Rules requiring compliant sewage treatment plants rather than old soakaway septic tanks.",
        cardSummary:
          "Chalk-stream GBR compliance and rural sewage plant installs.",
        heroSummary:
          "Compare compliant septic upgrade quotes around Winchester.",
        faqs: [
          {
            q: "Do I need a permit?",
            a: "Depends on discharge point and SPZ.",
          },
          {
            q: "How long does installation take?",
            a: "Typically 3 to 5 days.",
          },
          { q: "What size plant do I need?", a: "Sized by bedroom count." },
        ],
      },
      {
        slug: "exeter",
        name: "Exeter",
        county: "Devon",
        region: "south-west",
        postcodes: ["EX1", "EX2", "EX5"],
        pricing: { projectLow: 6000, projectHigh: 12800 },
        localHighlights: [
          "Heavy clay drainage fields",
          "East Devon rural cottages",
          "Exe Valley",
        ],
        localOverview:
          "Heavy Devon clay around Exeter frequently fails percolation tests, making packaged sewage treatment plants discharging to a watercourse the standard compliant upgrade route.",
        cardSummary: "Clay-soil percolation alternatives across East Devon.",
        heroSummary: "Compare local Devon sewage treatment plant installers.",
        faqs: [
          {
            q: "Can I use a soakaway in clay?",
            a: "Often not; percolation tests decide.",
          },
          {
            q: "Is Building Control needed?",
            a: "Yes, for new treatment plants.",
          },
          { q: "How often is servicing required?", a: "Usually once a year." },
        ],
      },
    ];

    const uniqueCheck = validateLocationUniqueness(
      homeownerLocations,
      homeownerSite.regions,
    );
    expect(uniqueCheck.errors).toEqual([]);
    expect(uniqueCheck.ok).toBe(true);

    const calc = runLeadgenCalculator(
      "project-estimate",
      { propertySize: "large", projectScope: "full-upgrade" },
      homeownerLocations[1].pricing,
    );
    expect(calc.ok).toBe(true);
    expect(calc.estimate.unit).toBe("project");
    expect(calc.estimate.low).toBeGreaterThan(6000);

    const checked = validateLeadgenEnquiry(
      {
        locationSlug: "exeter",
        postcode: "EX5 1AA",
        propertySize: "medium",
        projectScope: "standard",
        timeframe: "within-30-days",
        contactName: "Sam Homeowner",
        email: "sam.homeowner@gmail.com",
        phone: "07700 900123",
        gdprConsent: true,
      },
      {
        tenantId: "septicsure",
        site: homeownerSite,
        pricing: homeownerLocations[1].pricing,
      },
    );
    expect(checked.ok).toBe(true);
    expect(checked.enquiry.company_name).toBe("");

    const ownerMail = formatOwnerAlertEmail({
      site: homeownerSite,
      enquiry: checked.enquiry,
    });
    const partnerMail = formatPartnerForwardEmail({
      site: homeownerSite,
      enquiry: checked.enquiry,
      partner: { company_name: "Devon Drainage Ltd" },
    });
    expect(ownerMail.body).toContain("project guide");
    expect(ownerMail.body).not.toContain("/month");
    expect(partnerMail.body).toContain("project guide");
    expect(partnerMail.body).not.toContain("/month");

    const regionMap = new Map(homeownerSite.regions.map((r) => [r.slug, r]));
    const pack = {
      site: homeownerSite,
      locations: homeownerLocations,
      guides: [],
      regions: homeownerSite.regions,
      liveRegions: homeownerSite.regions,
      plannedRegions: [],
      regionMap,
      locationMap: new Map(homeownerLocations.map((l) => [l.slug, l])),
      locationsByRegion: new Map([
        ["south-east", [homeownerLocations[0]]],
        ["south-west", [homeownerLocations[1]]],
      ]),
    };

    const html = renderLeadgenCalculatorPage({
      pack,
      basePath: "",
      origin: "https://septicsure.co.uk",
    });
    expect(html).toContain("Septic Upgrade Cost Calculator");
    expect(html).toContain("Get 3 Installer Quotes");
    expect(html).toContain("data-lg-project-price");
    expect(html).not.toContain("Office Cleaning Calculator");
    expect(html).not.toContain("%3ECD%3C");
    expect(html).toContain("%3ESS%3C");
    expect(html).not.toContain('name="companyName"');

    // Dynamic Wave 2 region fallback in partner validation
    const swForward = validateLeadgenForward({
      enquiry: {
        id: "e-sw",
        location_slug: "south-west",
        forwarded_partners: [],
      },
      partner: {
        id: "p-sw",
        active: true,
        locations: ["exeter"],
      },
      pack,
    });
    expect(swForward.ok).toBe(true);

    // Out-of-region postcode check on CleanDesk UK (only South East is live)
    const cdPack = loadLeadgenSite(ROOT, "cleandeskuk");
    expect(
      isEnquiryInLiveRegion({
        pack: cdPack,
        locationSlug: "uk",
        postcode: "RG1 3EU",
      }),
    ).toBe(true);
    expect(
      isEnquiryInLiveRegion({
        pack: cdPack,
        locationSlug: "uk",
        postcode: "MK7 6AA",
      }),
    ).toBe(true);
    expect(
      isEnquiryInLiveRegion({
        pack: cdPack,
        locationSlug: "uk",
        postcode: "MK40 1AA",
      }),
    ).toBe(false);
    expect(
      isEnquiryInLiveRegion({
        pack: cdPack,
        locationSlug: "uk",
        postcode: "LS1 4AP",
      }),
    ).toBe(false);
  });
});

describe("scheduled publishAt drip publishing, Desk queue & IndexNow (shared chassis)", () => {
  it("filters live vs future guides dynamically and fails closed on invalid dates", () => {
    const guides = [
      { slug: "always-live", title: "Always Live" },
      { slug: "jan-guide", title: "Jan Guide", publishAt: "2027-01-05" },
      { slug: "feb-guide", title: "Feb Guide", publishAt: "2027-02-16" },
      { slug: "bad-date", title: "Bad Date", publishAt: "not-a-date" },
      {
        slug: "impossible-date",
        title: "Impossible Date",
        publishAt: "2027-02-29",
      },
    ];
    const beforeJan = new Date("2027-01-04T23:59:59Z");
    const onJan = new Date("2027-01-05T00:00:00Z");
    const afterFeb = new Date("2027-03-05T00:00:00Z");

    expect(getLiveGuides(guides, beforeJan).map((g) => g.slug)).toEqual([
      "always-live",
    ]);
    expect(getScheduledGuides(guides, beforeJan).map((g) => g.slug)).toEqual([
      "jan-guide",
      "feb-guide",
    ]);
    expect(isGuideLive(guides[3], afterFeb)).toBe(false);
    expect(isGuideLive(guides[4], afterFeb)).toBe(false);

    expect(getLiveGuides(guides, onJan).map((g) => g.slug)).toEqual([
      "always-live",
      "jan-guide",
    ]);
    expect(getScheduledGuides(guides, onJan).map((g) => g.slug)).toEqual([
      "feb-guide",
    ]);
    expect(getLiveGuides(guides, afterFeb).map((g) => g.slug)).toEqual([
      "always-live",
      "jan-guide",
      "feb-guide",
    ]);
  });

  it("404s future publishAt guides, excludes them from /sitemap.xml, /guides/, home and related links, then publishes automatically on rollover without cache clear", async () => {
    let clock = new Date("2026-12-20T12:00:00Z");
    const app = express();
    app.use(createLeadgenRouter({ getNow: () => clock }));
    app.use(
      createSeoRouter({
        publicBaseUrl: "https://cleandeskuk.co.uk",
        getNow: () => clock,
      }),
    );

    const futureSlug = "office-handover-end-of-lease-cleaning-checklist-uk";
    const host = "cleandeskuk.co.uk";

    await withServer(app, async (request) => {
      // Before publishAt (2027-01-05): 404 on both slash and slashless URLs
      const futureRes = await request(`/guides/${futureSlug}/`, { host });
      expect(futureRes.status).toBe(404);
      const futureNoSlash = await request(`/guides/${futureSlug}`, { host });
      expect(futureNoSlash.status).toBe(404);

      const guidesIndexBefore = await request("/guides/", { host });
      expect(guidesIndexBefore.status).toBe(200);
      expect(guidesIndexBefore.body).not.toContain(futureSlug);

      const homeBefore = await request("/", { host });
      expect(homeBefore.status).toBe(200);
      expect(homeBefore.body).not.toContain(futureSlug);

      const liveGuideBefore = await request(
        "/guides/office-cleaning-cost-guide-south-east/",
        { host },
      );
      expect(liveGuideBefore.status).toBe(200);
      expect(liveGuideBefore.body).not.toContain(futureSlug);

      const sitemapBefore = await request("/sitemap.xml", { host });
      expect(sitemapBefore.status).toBe(200);
      expect(sitemapBefore.body).not.toContain(futureSlug);

      const deskBefore = await request("/desk/", { host });
      expect(deskBefore.status).toBe(200);
      expect(deskBefore.body).toContain("Scheduled Guides");
      expect(deskBefore.body).toContain("5 queued · 5 live");
      expect(deskBefore.body).toContain("2027-01-05");

      // Roll the clock forward past 2027-01-05 without clearing cache or restarting
      clock = new Date("2027-01-05T00:00:01Z");

      const futureResAfter = await request(`/guides/${futureSlug}/`, { host });
      expect(futureResAfter.status).toBe(200);
      expect(futureResAfter.body).toContain(
        "Office Handover &amp; End-of-Lease Commercial Cleaning Checklist",
      );

      const guidesIndexAfter = await request("/guides/", { host });
      expect(guidesIndexAfter.status).toBe(200);
      expect(guidesIndexAfter.body).toContain(futureSlug);

      const homeAfter = await request("/", { host });
      expect(homeAfter.status).toBe(200);
      expect(homeAfter.body).toContain(futureSlug);

      const sitemapAfter = await request("/sitemap.xml", { host });
      expect(sitemapAfter.status).toBe(200);
      expect(sitemapAfter.body).toContain(
        `/guides/${futureSlug}/</loc><lastmod>2027-01-05</lastmod>`,
      );

      const deskAfter = await request("/desk/", { host });
      expect(deskAfter.status).toBe(200);
      expect(deskAfter.body).toContain("4 queued · 6 live");
      expect(deskAfter.body).toContain("2027-01-26");
    });
  });

  it("works identically for a generic non-CleanDesk leadgen tenant pack and supports optional IndexNow key files", async () => {
    const genericSite = {
      tenantId: "warmroofuk",
      slug: "warmroofuk",
      brandName: "WarmRoof UK",
      brandMark: "WR",
      b2bOnly: false,
      updatedAt: "2026-12-12",
      indexNowKey: "warmroof-indexnow-key-2027",
      serviceLabel: "Conservatory warm roof",
      homeTitle: "Conservatory Warm Roof Quotes UK | WarmRoof UK",
      metaDescription: "Compare UK solid conservatory roof quotes.",
      heroTitle: "Compare UK conservatory warm roof quotes",
      heroSubtitle: "Local solid roof specialists.",
      regions: [{ slug: "south-west", name: "South West", status: "live" }],
    };
    const genericLocations = [
      {
        slug: "bristol",
        name: "Bristol",
        county: "Bristol",
        region: "south-west",
        postcodes: ["BS1", "BS8"],
        localHighlights: ["Clifton", "Redland", "Filton"],
        cardSummary: "Local Bristol roof installers.",
        localOverview:
          "Detailed local Bristol conservatory warm roof overview.",
        pricing: { projectLow: 6500, projectHigh: 11500 },
        faqs: [],
      },
    ];
    const genericGuides = [
      {
        slug: "building-regs-solid-conservatory-roof",
        category: "Regulations",
        readMinutes: 5,
        updatedAt: "2026-12-12",
        title: "Building Regulations for Solid Conservatory Roofs in England",
        summary: "What LABC approval covers.",
        sections: [
          { heading: "Part L rules", paragraphs: ["Check U-values."] },
        ],
        faqs: [],
      },
      {
        slug: "tiled-vs-insulated-panel-roof-2027",
        category: "Comparison",
        readMinutes: 6,
        publishAt: "2027-02-01",
        title: "Tiled vs Insulated Panel Conservatory Roofs (2027 Guide)",
        summary: "Weight, thermal value, and cost comparison.",
        sections: [
          {
            heading: "Thermal U-values",
            paragraphs: ["Compare 0.15 vs 0.18."],
          },
        ],
        faqs: [],
      },
    ];
    const genericPack = {
      slug: "warmroofuk",
      site: genericSite,
      regions: genericSite.regions,
      liveRegions: genericSite.regions,
      plannedRegions: [],
      regionMap: new Map(genericSite.regions.map((r) => [r.slug, r])),
      locations: genericLocations,
      locationMap: new Map(genericLocations.map((l) => [l.slug, l])),
      locationsByRegion: new Map([["south-west", genericLocations]]),
      guides: genericGuides,
      guideMap: new Map(genericGuides.map((g) => [g.slug, g])),
    };

    const before = new Date("2027-01-15T12:00:00Z");
    const after = new Date("2027-02-01T00:00:00Z");

    // Sitemap gates future guide cleanly for non-CleanDesk hub
    const smBefore = buildLeadgenSitemapPaths(genericPack, before);
    expect(
      smBefore.some(
        (u) => u.path === "/guides/tiled-vs-insulated-panel-roof-2027/",
      ),
    ).toBe(false);
    const smAfter = buildLeadgenSitemapPaths(genericPack, after);
    const publishedEntry = smAfter.find(
      (u) => u.path === "/guides/tiled-vs-insulated-panel-roof-2027/",
    );
    expect(publishedEntry).toBeTruthy();
    expect(publishedEntry.lastmod).toBe("2027-02-01");

    // Home, guides index, related links, and Desk all respond dynamically to now
    expect(
      renderLeadgenHome({
        pack: genericPack,
        basePath: "",
        origin: "https://warmroofuk.co.uk",
        now: before,
      }),
    ).not.toContain("tiled-vs-insulated-panel-roof-2027");
    expect(
      renderLeadgenHome({
        pack: genericPack,
        basePath: "",
        origin: "https://warmroofuk.co.uk",
        now: after,
      }),
    ).toContain("tiled-vs-insulated-panel-roof-2027");
    expect(
      renderLeadgenGuidesIndex({
        pack: genericPack,
        basePath: "",
        origin: "https://warmroofuk.co.uk",
        now: before,
      }),
    ).not.toContain("tiled-vs-insulated-panel-roof-2027");
    expect(
      renderLeadgenGuidePage({
        pack: genericPack,
        guide: genericGuides[0],
        basePath: "",
        origin: "https://warmroofuk.co.uk",
        now: before,
      }),
    ).not.toContain("tiled-vs-insulated-panel-roof-2027");

    const deskBefore = renderLeadgenDeskPage({
      pack: genericPack,
      basePath: "",
      origin: "https://warmroofuk.co.uk",
      now: before,
    });
    expect(deskBefore).toContain("Scheduled Guides");
    expect(deskBefore).toContain("1 queued · 1 live");
    expect(deskBefore).toContain("2027-02-01");

    const deskAfter = renderLeadgenDeskPage({
      pack: genericPack,
      basePath: "",
      origin: "https://warmroofuk.co.uk",
      now: after,
    });
    expect(deskAfter).toContain("0 queued · 2 live");

    // IndexNow key-file route works when site.indexNowKey is set on a cached pack
    const cdPack = loadLeadgenSite(ROOT, "cleandeskuk");
    const prevKey = cdPack.site.indexNowKey;
    cdPack.site.indexNowKey = "cd-indexnow-test-key-9999";
    try {
      const app = express();
      app.use(createLeadgenRouter());
      await withServer(app, async (request) => {
        const okRes = await request("/cd-indexnow-test-key-9999.txt", {
          host: "cleandeskuk.co.uk",
        });
        expect(okRes.status).toBe(200);
        expect(okRes.headers["content-type"]).toContain("text/plain");
        expect(okRes.body).toBe("cd-indexnow-test-key-9999");

        const wrongRes = await request("/wrong-key-12345678.txt", {
          host: "cleandeskuk.co.uk",
        });
        expect(wrongRes.status).toBe(404);
      });
    } finally {
      if (prevKey === undefined) delete cdPack.site.indexNowKey;
      else cdPack.site.indexNowKey = prevKey;
    }
  });
});
