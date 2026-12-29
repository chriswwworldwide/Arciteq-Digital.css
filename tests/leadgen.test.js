import { describe, it, expect, vi } from "vitest";
import { readFileSync } from "node:fs";
import http from "node:http";
import { runInNewContext } from "node:vm";
import express from "express";
import * as solarModule from "../leadgen-chassis/solar-battery.js";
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
import {
  calculateSolarBatteryEstimate,
  runLeadgenCalculator,
} from "../src/leadgen-calculator.js";
import {
  validateLeadgenEnquiry,
  isBusinessEmail,
  formatOwnerAlertEmail,
  formatOwnerWhatsappAlert,
  formatPartnerForwardEmail,
  formatBuyerConfirmationEmail,
  sanitizeAttribution,
  getIsoWeekKey,
  formatWeeklyLeadgenDigest,
} from "../src/leadgen-scoring.js";
import {
  renderLeadgenHome,
  renderLeadgenCalculatorPage,
  renderLeadgenRegionPage,
  renderLeadgenLocationPage,
  renderLeadgenGuidesIndex,
  renderLeadgenGuidePage,
  renderLeadgenLegalPage,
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
  sendCallMeBotWhatsApp,
  validateLeadgenForward,
  processLeadgenScheduledGuideEvents,
  runWeeklyLeadgenDigest,
} from "../server/leadgen.js";
import { computeAreasMissingPartners } from "../server/leadgen-db.js";
import { createSeoRouter } from "../server/seo.js";

const ROOT = process.cwd();

async function withServer(app, fn) {
  const server = app.listen(0);
  await new Promise((r) => server.once("listening", r));
  const { port } = server.address();
  const request = (
    reqPath,
    { host, method = "GET", headers = {}, body = null } = {},
  ) =>
    new Promise((resolve, reject) => {
      const reqHeaders = { ...(host ? { Host: host } : {}), ...headers };
      const req = http.request(
        {
          hostname: "127.0.0.1",
          port,
          path: reqPath,
          method,
          headers: reqHeaders,
        },
        (res) => {
          let respBody = "";
          res.setEncoding("utf8");
          res.on("data", (chunk) => {
            respBody += chunk;
          });
          res.on("end", () =>
            resolve({
              status: res.statusCode,
              headers: res.headers,
              body: respBody,
            }),
          );
        },
      );
      req.on("error", reject);
      if (body != null) req.write(body);
      req.end();
    });
  try {
    return await fn(request);
  } finally {
    await new Promise((r) => server.close(r));
  }
}

describe("leadgen mobile navigation", () => {
  it("collapses the menu only when a nav link is selected", () => {
    const handlers = {};
    const navBtn = {
      addEventListener: (_type, handler) => (handlers.toggle = handler),
      setAttribute: vi.fn(),
    };
    const nav = {
      addEventListener: (_type, handler) => (handlers.navClick = handler),
      classList: { toggle: vi.fn(() => true), remove: vi.fn() },
    };
    runInNewContext(
      readFileSync(
        new URL("../leadgen-chassis/app.js", import.meta.url),
        "utf8",
      ),
      {
        document: {
          querySelector: () => navBtn,
          getElementById: () => nav,
          querySelectorAll: () => [],
        },
        window: { location: { pathname: "/integralsolar/" } },
        sessionStorage: { getItem: () => null, setItem: () => {} },
        URLSearchParams,
      },
    );

    handlers.toggle();
    handlers.navClick({ target: { closest: () => null } });
    expect(nav.classList.remove).not.toHaveBeenCalled();
    expect(navBtn.setAttribute).toHaveBeenLastCalledWith(
      "aria-expanded",
      "true",
    );

    const closest = vi.fn(() => ({ href: "#roof-survey" }));
    handlers.navClick({ target: { closest } });
    expect(closest).toHaveBeenCalledWith("a[href]");
    expect(nav.classList.remove).toHaveBeenCalledWith("is-open");
    expect(navBtn.setAttribute).toHaveBeenLastCalledWith(
      "aria-expanded",
      "false",
    );
  });
});

describe("Integral Solar preview", () => {
  it("calculates a default price, generation, savings and payback and updates the selected scope", () => {
    const defaults = calculateSolarBatteryEstimate();
    expect(defaults).toMatchObject({
      inputs: {
        systemSizeKw: 4.8,
        batteryKwh: 10,
        roofAspect: "south",
        evCharger: false,
        propertyType: "semi-detached",
      },
      estimate: { low: 8500, high: 11500, unit: "project" },
      panelCount: 11,
      annualGenerationKwh: 4320,
      annualSavings: { low: 609, high: 996 },
      paybackYears: { low: 9, high: 19 },
    });
    const solarOnly = runLeadgenCalculator("solar-battery", {
      systemSizeKw: "3.6",
      batteryKwh: "0",
      roofAspect: "east-west",
    });
    expect(solarOnly.inputs.batteryKwh).toBe(0);
    expect(solarOnly.estimate.low).toBeLessThan(defaults.estimate.low);
    expect(solarOnly.annualGenerationKwh).toBe(2722);
    expect(
      calculateSolarBatteryEstimate({ roofAspect: "not-sure" }),
    ).toMatchObject({
      inputs: { roofAspect: "not-sure" },
      annualGenerationKwh: 3974,
      estimate: defaults.estimate,
    });
    const larger = calculateSolarBatteryEstimate({
      systemSizeKw: 8,
      batteryKwh: 15,
      roofAspect: "flat",
      evCharger: true,
      propertyType: "detached",
    });
    expect(larger.estimate.high).toBeGreaterThan(defaults.estimate.high);
    expect(larger.surveyHeadline).toContain("flat-roof");
    expect(
      calculateSolarBatteryEstimate({
        batteryKwh: "",
        systemSizeKw: 100,
        roofAspect: "__proto__",
        propertyType: [],
      }),
    ).toEqual(defaults);
  });

  it("renders the Wallasey default estimate on the server and serves live local content", async () => {
    const pack = loadLeadgenSite(ROOT, "integralsolar");
    const wallasey = pack.locationMap.get("wallasey");
    const expected = calculateSolarBatteryEstimate({}, wallasey.pricing);
    const app = express();
    app.use(createLeadgenRouter());
    const gb = (value) => value.toLocaleString("en-GB");
    await withServer(app, async (request) => {
      const home = await request("/integralsolar/");
      expect(home.status).toBe(200);
      expect(home.body).toMatch(
        /<h2>Get solar-ready<\/h2>[\s\S]+?<h2 id="faq-heading">Home Solar &amp; Battery Storage FAQs<\/h2>[\s\S]+?<h2>Local solar guides for the Wirral<\/h2>/,
      );
      expect(home.body).toContain(
        "<summary>What happens after I request a roof survey?</summary>",
      );
      expect(home.body).toContain("A written quote can then set out");
      expect(home.body).not.toContain(
        "Does submitting this form book a visit?",
      );
      expect(home.body).not.toMatch(/booking preview|test (contact )?details/i);
      expect(home.body).not.toContain('class="lg-helper-note"');
      expect(home.body).not.toContain('class="lg-reassurance"');
      expect(home.body).toContain('value="wallasey" selected');
      expect(home.body).toContain("Request a free roof survey");
      expect(home.body).toContain("Book your free roof survey");
      expect(home.body).toContain(
        "Your Calculator choices above are already entered below.",
      );
      expect(home.body).toContain('content="noindex, nofollow"');
      expect(home.body).toContain(
        'data-solar-result="price">£8,500–£11,500</div>',
      );
      expect(home.body).toContain("Typical 3-bedroom home");
      expect(home.body).toContain("4.8 kW · About 11 panels");
      expect(home.body).toContain("Typical evening and overnight use");
      expect(home.body).toContain('value="not-sure">Not sure');
      expect(home.body).toContain("Updates automatically");
      expect(home.body).toMatch(
        /<div class="lg-calc-grid lg-card">\s*<div class="lg-calc-inputs">[\s\S]+?<div class="lg-calc-result-card">/,
      );
      expect(home.body).toMatch(
        /lg-calc-result-card[\s\S]+?<\/div>\s*<\/div>\s*<\/div>\s*<div class="lg-card lg-survey-card">\s*<form/,
      );
      expect(home.body).toContain(
        'data-solar-result="summary">4.8 kW solar · 10 kWh battery · No electric car charger · £8,500–£11,500</span>',
      );
      expect(home.body).toContain("2. Timing &amp; notes");
      expect(home.body).not.toContain('name="situation"');
      expect(home.body).not.toContain("Current situation");
      expect(home.body).toContain('placeholder="0151 ... or 07..."');
      expect(home.body).toContain(
        `data-solar-result="price">£${gb(expected.estimate.low)}–£${gb(expected.estimate.high)}</div>`,
      );
      expect(home.body).toContain(`${gb(expected.annualGenerationKwh)} kWh/yr`);
      expect(home.body).toContain(
        `£${gb(expected.annualSavings.low)}–£${gb(expected.annualSavings.high)}/yr`,
      );
      expect(home.body).toContain(expected.surveyHeadline);
      const local = await request("/integralsolar/areas/heswall/");
      expect(local.status).toBe(200);
      expect(local.body).toContain('value="heswall" selected');
      expect(local.body).toContain('data-solar-result="price">£8,900–£12,300');
      for (const page of [home, local]) {
        expect(page.body).toContain('data-survey-cta href="#roof-survey"');
        expect(page.body).toContain('id="roof-survey" data-lg-form');
      }
      for (const path of [
        "/integralsolar/calculator/",
        "/integralsolar/wirral-merseyside/",
      ]) {
        const page = await request(path);
        expect(page.status).toBe(200);
        expect(page.body).toContain('data-survey-cta href="#roof-survey"');
        expect(page.body).toContain('id="roof-survey" data-lg-form');
      }
      const guide = await request(
        "/integralsolar/guides/solar-vat-smart-export-guarantee/",
      );
      expect(guide.status).toBe(200);
      expect(guide.body).toContain("HMRC: VAT on energy-saving materials");
      expect(guide.body).toContain(
        'data-survey-cta href="/integralsolar/calculator/#roof-survey"',
      );
    });
  });

  it("keeps the Integral Solar preview out of tenant and shared sitemaps", async () => {
    const app = express();
    app.use(createLeadgenRouter());
    app.use(createSeoRouter());
    await withServer(app, async (request) => {
      const host = "integralsolar.localhost";
      const home = await request("/", { host });
      expect(home.status).toBe(200);
      expect(home.body).toContain('content="noindex, nofollow"');
      const tenantSitemap = await request("/sitemap.xml", { host });
      expect(tenantSitemap.status).toBe(200);
      expect(tenantSitemap.body).not.toContain("<loc>");
      const sharedSitemap = await request("/sitemap.xml");
      expect(sharedSitemap.status).toBe(200);
      expect(sharedSitemap.body).not.toContain("integralsolar");
      const previewSitemap = await request("/integralsolar/sitemap.xml");
      expect(previewSitemap.status).toBe(404);
    });
  });

  it("carries the live solar setup into the survey without a separate scope choice", async () => {
    const source = readFileSync(
      new URL("../leadgen-chassis/app.js", import.meta.url),
      "utf8",
    ).replace('import("./solar-battery.js")', "Promise.resolve(solarModule)");
    const fields = new Map();
    const handlers = new Map();
    const priceWrite = vi.fn();
    const animate = vi.fn();
    const motion = { matches: false };
    let priceText = "£8,500–£11,500";
    const price = {
      get textContent() {
        return priceText;
      },
      set textContent(value) {
        priceText = value;
        priceWrite(value);
      },
      dataset: { solarResult: "price" },
    };
    const summary = { textContent: "", dataset: { solarResult: "summary" } };
    const status = { classList: { remove() {}, add() {} } };
    const postcode = { value: "" };
    const next = {
      addEventListener: (type, callback) =>
        handlers.set(`next:${type}`, callback),
      getAttribute: () => "2",
    };
    const form = {
      addEventListener: (type, callback) => handlers.set(type, callback),
      querySelector: () => postcode,
      querySelectorAll: (selector) =>
        selector === "[data-next-step]" ? [next] : [],
    };
    const shell = {
      getAttribute: () =>
        JSON.stringify({
          tenantId: "integralsolar",
          calculatorType: "solar-battery",
          postcodePlaceholder: "e.g. CH45 2PB",
        }),
      addEventListener: (type, callback) => handlers.set(type, callback),
      querySelector: (selector) =>
        ({
          "[data-lg-form]": form,
          "[data-lg-status]": status,
          ".lg-calc-result-card": { animate },
        })[selector] || fields.get(selector),
      querySelectorAll: (selector) =>
        selector === "[data-solar-result]" ? [price, summary] : [],
    };
    const fetch = vi.fn(async () => ({
      ok: false,
      json: async () => ({ error: "Test validation error" }),
    }));
    runInNewContext(source, {
      solarModule,
      document: {
        querySelector: () => null,
        getElementById: () => null,
        querySelectorAll: () => [shell],
      },
      window: {
        location: { pathname: "/integralsolar/" },
        matchMedia: (query) =>
          query === "(prefers-reduced-motion: reduce)" ? motion : {},
      },
      sessionStorage: { getItem: () => null, setItem: () => {} },
      URLSearchParams,
      FormData: class {
        get(name) {
          return name === "postcode" ? postcode.value : null;
        }
      },
      fetch,
    });
    await Promise.resolve();
    await Promise.resolve();

    expect(priceWrite).not.toHaveBeenCalled();
    expect(animate).not.toHaveBeenCalled();
    handlers.get("next:click")();
    expect(status.textContent).toBe(
      "Please enter a valid UK postcode (e.g. CH45 2PB).",
    );
    expect(fetch).not.toHaveBeenCalled();
    postcode.value = "CH45 2PB";
    handlers.get("next:click")();
    expect(status.textContent).toBe("");

    for (const [batteryKwh, evCharger, situation] of [
      ["0", true, "new-solar"],
      ["10", false, "solar-battery"],
    ]) {
      fields.set('[name="batteryKwh"]:checked', { value: batteryKwh });
      fields.set('[name="evCharger"]', { checked: evCharger });
      motion.matches = batteryKwh === "10";
      handlers.get("input")();
      handlers.get("change")();
      expect(animate).toHaveBeenCalledTimes(1);
      expect(summary.textContent).toContain(
        evCharger ? "With electric car charger" : "No electric car charger",
      );
      expect(summary.textContent).toContain(
        batteryKwh === "0" ? "No battery" : "10 kWh battery",
      );
      await handlers.get("submit")({ preventDefault() {} });
      const [, request] = fetch.mock.lastCall;
      expect(JSON.parse(request.body)).toMatchObject({
        situation,
        calculator: { batteryKwh, evCharger },
      });
      expect(status.textContent).toBe("Test validation error");
    }
  });

  it("validates a roof survey request without storing it or sending notifications", async () => {
    const findRecentEnquiry = vi.fn();
    const insertEnquiry = vi.fn();
    const sendEmail = vi.fn();
    const sendWhatsApp = vi.fn();
    const app = express();
    app.use(express.json());
    app.use(
      createLeadgenRouter({
        findRecentEnquiry,
        insertEnquiry,
        sendEmail,
        sendWhatsApp,
      }),
    );
    const body = {
      tenant_id: "integralsolar",
      locationSlug: "wallasey",
      postcode: "CH45 2PB",
      contactName: "Preview Tester",
      email: "preview@example.com",
      phone: "07700 900123",
      gdprConsent: true,
      calculator: {
        systemSizeKw: "6",
        batteryKwh: "5",
        roofAspect: "flat",
        evCharger: true,
      },
    };
    await withServer(app, async (request) => {
      const submit = (payload) =>
        request("/api/leadgen/enquiry", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Referer: "http://localhost/integralsolar/",
          },
          body: JSON.stringify(payload),
        });
      const missingConsent = await submit({ ...body, gdprConsent: false });
      expect(missingConsent.status).toBe(400);
      expect(JSON.parse(missingConsent.body).error).toContain(
        "roof survey request",
      );
      const response = await submit(body);
      expect(response.status).toBe(200);
      expect(JSON.parse(response.body)).toMatchObject({
        ok: true,
        preview: true,
        ref: "PREVIEW",
        estimate: calculateSolarBatteryEstimate(body.calculator).estimate,
      });
      for (const postcode of ["CH46 0AB", "CH49 6JZ"]) {
        const local = await submit({ ...body, postcode });
        expect(local.status).toBe(200);
        expect(JSON.parse(local.body).confirmationMessage).toContain(
          "Your roof survey request passed the preview checks.",
        );
      }
      const outside = await submit({ ...body, postcode: "RG1 3EU" });
      expect(JSON.parse(outside.body).confirmationMessage).toContain("outside");
    });
    for (const sideEffect of [
      findRecentEnquiry,
      insertEnquiry,
      sendEmail,
      sendWhatsApp,
    ]) {
      expect(sideEffect).not.toHaveBeenCalled();
    }
  });
});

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

      // Slashless landing URLs must preserve Bing/UTM query params across the 301 redirect
      const slashless = await get(
        "/areas/reading?utm_source=bing&utm_term=reading+office+cleaning&msclkid=abc123",
        { host: "cleandeskuk.co.uk" },
      );
      expect(slashless.status).toBe(301);
      expect(slashless.headers.location).toBe(
        "/areas/reading/?utm_source=bing&utm_term=reading+office+cleaning&msclkid=abc123",
      );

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
    expect(
      isEnquiryInLiveRegion({
        pack: cdPack,
        locationSlug: "southampton",
        postcode: "PO15 7AD",
      }),
    ).toBe(true);
    // Uncovered postcode entered on a preselected live town page must still be flagged out-of-region
    expect(
      isEnquiryInLiveRegion({
        pack: cdPack,
        locationSlug: "reading",
        postcode: "LS1 4AP",
      }),
    ).toBe(false);
  });

  it("persists paid/organic attribution, situation, and preferredContact in payload & emails", () => {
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
        situation: "switching",
        preferredContact: "email-first",
        gdprConsent: true,
        sourcePath: "/calculator/",
        attribution: {
          utm_source: "bing",
          utm_medium: "cpc",
          utm_campaign: "se-office-calc",
          utm_term: "office cleaning cost reading",
          msclkid: "msclk_abc123",
          referrer: "https://www.bing.com/",
          landing_path: "/areas/reading/",
          ignored_extra: "should-not-persist",
        },
        calculator: {
          sizeMode: "desks",
          desks: 50,
          visitsPerWeek: 5,
          washrooms: 3,
          kitchens: 1,
          outOfHours: true,
        },
      },
      { site: pack.site, location: pack.locationMap.get("reading") },
    );

    expect(checked.ok).toBe(true);
    const payload = checked.enquiry.calculator_payload;
    expect(payload.situation).toBe("switching");
    expect(payload.preferredContact).toBe("email-first");
    expect(payload.attribution).toEqual({
      utm_source: "bing",
      utm_medium: "cpc",
      utm_campaign: "se-office-calc",
      utm_term: "office cleaning cost reading",
      msclkid: "msclk_abc123",
      referrer: "https://www.bing.com/",
      landing_path: "/areas/reading/",
    });
    expect(sanitizeAttribution({})).toBeNull();

    const ownerMail = formatOwnerAlertEmail({
      site: pack.site,
      enquiry: checked.enquiry,
      deskUrl: "https://cleandeskuk.co.uk/desk/",
    });
    expect(ownerMail.body).toContain("Bing Ads");
    expect(ownerMail.body).toContain('keyword: "office cleaning cost reading"');
    expect(ownerMail.body).toContain(
      "Current situation: Switching current contractor",
    );
    expect(ownerMail.body).toContain("Preferred contact: Email first");

    const partnerMail = formatPartnerForwardEmail({
      site: pack.site,
      enquiry: checked.enquiry,
      partner: { company_name: "Berkshire Commercial Clean" },
    });
    expect(partnerMail.body).toContain(
      "Current situation: Switching current contractor",
    );
    expect(partnerMail.body).toContain("Preferred contact: Email first");

    // Buyer confirmation email: in-region vs out-of-region
    const inRegionMail = formatBuyerConfirmationEmail({
      site: pack.site,
      enquiry: checked.enquiry,
      refId: "REF-1234ABCD",
      inLiveRegion: true,
    });
    expect(inRegionMail.subject).toContain("REF-1234ABCD");
    expect(inRegionMail.body).toContain("Reference: REF-1234ABCD");
    expect(inRegionMail.body).toContain("Saved guide estimate:");
    expect(inRegionMail.body).toContain("What happens next:");
    expect(inRegionMail.body).toContain("up to 3 vetted local firms");
    expect(inRegionMail.body).not.toContain("Wave 2 regional coverage");

    const outOfRegionMail = formatBuyerConfirmationEmail({
      site: pack.site,
      enquiry: checked.enquiry,
      refId: "REF-9999ZZZZ",
      inLiveRegion: false,
    });
    expect(outOfRegionMail.body).toContain("Wave 2 regional coverage");
  });

  it("renders desks-first toggle, desk presets, CRO copy, vetting strip, Confirmation Card, and zero 'sold' wording", () => {
    const pack = loadLeadgenSite(ROOT, "cleandeskuk");
    const html = renderLeadgenHome({
      pack,
      basePath: "",
      origin: "https://cleandeskuk.co.uk",
    });

    // Desks-first segmented toggle + 1-tap presets
    expect(html).toContain('data-size-toggle="desks"');
    expect(html).toContain('data-size-toggle="sqft"');
    expect(html).toContain(
      'id="lg-size-mode" name="sizeMode" type="hidden" value="desks"',
    );
    expect(html).toContain('data-desk-preset="10"');
    expect(html).toContain('data-desk-preset="25"');
    expect(html).toContain('data-desk-preset="50"');
    expect(html).toContain('data-desk-preset="100"');

    // Step 1/2/3 CRO copy & qualifiers
    expect(html).toContain("Check local availability →");
    expect(html).toContain("Takes 30 seconds · 100% free");
    expect(html).toContain("Current situation");
    expect(html).toContain("Switching current contractor");
    expect(html).toContain("Preferred contact");
    expect(html).toContain("Email first");
    expect(html).toContain(
      "100% free, no obligation · Max 3 local firms · No spam calls",
    );

    // Trust strip + Confirmation Card + copy hygiene
    expect(html).toContain("How we vet local partners");
    expect(html).toContain(
      "Public liability &amp; employer&#39;s insurance verified",
    );
    expect(html).toContain("data-lg-confirm");
    expect(html).toContain("Calculate another estimate");
    expect(html).toContain(
      "Explicit UK GDPR consent — shared only with up to 3 matched local firms",
    );
    expect(html.toLowerCase()).not.toMatch(/\bsold\b/);
  });

  it("enforces 24-hour duplicate-submission guard and sends non-blocking buyer confirmation email", async () => {
    const stored = [];
    const sentEmails = [];

    const app = express();
    app.use(express.json());
    app.use(
      createLeadgenRouter({
        alertEmailTo: "owner@cleandeskuk.co.uk",
        findRecentEnquiry: async (tenantId, { email, postcode }) => {
          const normPc = postcode.toUpperCase().replace(/[\s-]+/g, "");
          return (
            stored.find(
              (r) =>
                r.tenant_id === tenantId &&
                r.email.toLowerCase() === email.toLowerCase() &&
                r.postcode.toUpperCase().replace(/[\s-]+/g, "") === normPc,
            ) || null
          );
        },
        insertEnquiry: async (tenantId, enquiry) => {
          const row = {
            id: "11111111-2222-3333-4444-555555555555",
            tenant_id: tenantId,
            ...enquiry,
          };
          stored.push(row);
          return row;
        },
        sendEmail: async (payload) => {
          sentEmails.push(payload);
          if (payload.to === "buyer@thamesvalleytech.co.uk") {
            throw new Error("Simulated transient mail failure");
          }
        },
      }),
    );

    const postEnquiry = (port, body) =>
      new Promise((resolve, reject) => {
        const data = JSON.stringify(body);
        const req = http.request(
          {
            hostname: "127.0.0.1",
            port,
            path: "/api/leadgen/enquiry",
            method: "POST",
            headers: {
              Host: "cleandeskuk.co.uk",
              "Content-Type": "application/json",
              "Content-Length": Buffer.byteLength(data),
            },
          },
          (res) => {
            let raw = "";
            res.on("data", (c) => (raw += c));
            res.on("end", () =>
              resolve({ status: res.statusCode, body: JSON.parse(raw) }),
            );
          },
        );
        req.on("error", reject);
        req.write(data);
        req.end();
      });

    const server = await new Promise((resolve) => {
      const s = app.listen(0, "127.0.0.1", () => resolve(s));
    });
    const { port } = server.address();

    try {
      const validBody = {
        tenant_id: "cleandeskuk",
        locationSlug: "reading",
        premisesType: "office",
        postcode: "RG1 3EU",
        timeframe: "within-30-days",
        situation: "switching",
        preferredContact: "email-first",
        companyName: "Thames Valley Tech Ltd",
        contactName: "Alex Patel",
        email: "Buyer@ThamesValleyTech.co.uk",
        phone: "0118 900 1234",
        gdprConsent: true,
        attribution: {
          utm_source: "bing",
          utm_medium: "cpc",
          utm_term: "reading office cleaning quotes",
          msclkid: "msclk_999",
        },
        calculator: {
          sizeMode: "desks",
          desks: 25,
          visitsPerWeek: 5,
          washrooms: 2,
          kitchens: 1,
          outOfHours: true,
        },
      };

      // First submission: 201 Created, inserts 1 row, sends owner + buyer emails (even though buyer mail rejects)
      const first = await postEnquiry(port, validBody);
      expect(first.status).toBe(201);
      expect(first.body.ok).toBe(true);
      expect(first.body.duplicate).toBe(false);
      expect(first.body.ref).toBe("REF-11111111");
      expect(stored).toHaveLength(1);
      expect(sentEmails).toHaveLength(2);
      expect(
        sentEmails.some(
          (m) =>
            m.to !== "buyer@thamesvalleytech.co.uk" &&
            m.body.includes("New B2B enquiry received on CleanDesk UK"),
        ),
      ).toBe(true);
      expect(
        sentEmails.some(
          (m) =>
            m.to === "buyer@thamesvalleytech.co.uk" &&
            m.subject.includes("REF-11111111"),
        ),
      ).toBe(true);

      // Repeat submission within 24h (different email case + postcode spacing): 200 OK, no new row, no extra emails
      const second = await postEnquiry(port, {
        ...validBody,
        email: "buyer@thamesvalleytech.co.uk",
        postcode: "rg13eu",
      });
      expect(second.status).toBe(200);
      expect(second.body.ok).toBe(true);
      expect(second.body.duplicate).toBe(true);
      expect(second.body.id).toBe(first.body.id);
      expect(second.body.ref).toBe("REF-11111111");
      expect(stored).toHaveLength(1);
      expect(sentEmails).toHaveLength(2);
    } finally {
      await new Promise((resolve) => server.close(resolve));
    }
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

  it("advances sitemap lastmod on / and /guides/ when scheduled guides unlock", () => {
    const pack = loadLeadgenSite(ROOT, "cleandeskuk");
    const day1 = new Date("2026-12-20T12:00:00Z");
    const week6 = new Date("2027-01-26T12:00:00Z");

    const smDay1 = buildLeadgenSitemapPaths(pack, day1);
    expect(smDay1.find((u) => u.path === "/")?.lastmod).toBe("2026-12-12");
    expect(smDay1.find((u) => u.path === "/guides/")?.lastmod).toBe(
      "2026-12-12",
    );

    const smWeek6 = buildLeadgenSitemapPaths(pack, week6);
    expect(smWeek6.find((u) => u.path === "/")?.lastmod).toBe("2027-01-26");
    expect(smWeek6.find((u) => u.path === "/guides/")?.lastmod).toBe(
      "2027-01-26",
    );
    expect(smWeek6.find((u) => u.path === "/calculator/")?.lastmod).toBe(
      "2026-12-12",
    );
  });

  it("decouples /privacy/ and /terms/ for non-cleaning homeowner hubs and removes banned wording on public pages", () => {
    const cdPack = loadLeadgenSite(ROOT, "cleandeskuk");
    const cdHome = renderLeadgenHome({
      pack: cdPack,
      basePath: "",
      origin: "https://cleandeskuk.co.uk",
    });
    const cdPrivacy = renderLeadgenLegalPage({
      pack: cdPack,
      kind: "privacy",
      basePath: "",
      origin: "https://cleandeskuk.co.uk",
    });
    const cdTerms = renderLeadgenLegalPage({
      pack: cdPack,
      kind: "terms",
      basePath: "",
      origin: "https://cleandeskuk.co.uk",
    });

    for (const html of [cdHome, cdPrivacy, cdTerms]) {
      const lower = html.toLowerCase();
      expect(lower).not.toContain("sell your details");
      expect(lower).not.toContain("data broker");
      expect(lower).not.toContain("billing reconciliation");
      expect(lower).not.toMatch(/\bsold\b/);
    }
    expect(cdPrivacy).toContain(
      "Your details are never passed to unrelated third-party marketing lists.",
    );
    expect(cdPrivacy).toContain(
      "for quote matching, service quality, and legal compliance",
    );

    const septicPack = {
      slug: "septicupgradeuk",
      site: {
        tenantId: "septicupgradeuk",
        slug: "septicupgradeuk",
        brandName: "SepticUpgrade UK",
        brandMark: "SU",
        countryName: "United Kingdom",
        b2bOnly: false,
        estimateUnit: "project",
        updatedAt: "2026-12-12",
        contactEmail: "hello@septicupgradeuk.co.uk",
        serviceLabel: "Septic tank and sewage treatment upgrades",
        specialistLabel: "vetted local drainage & sewage treatment installers",
      },
      regions: [],
      liveRegions: [],
      plannedRegions: [],
      locations: [],
      guides: [],
    };
    const septicPrivacy = renderLeadgenLegalPage({
      pack: septicPack,
      kind: "privacy",
      basePath: "",
      origin: "https://septicupgradeuk.co.uk",
    });
    const septicTerms = renderLeadgenLegalPage({
      pack: septicPack,
      kind: "terms",
      basePath: "",
      origin: "https://septicupgradeuk.co.uk",
    });

    expect(septicPrivacy).toContain("SepticUpgrade UK");
    expect(septicPrivacy).toContain("hello@septicupgradeuk.co.uk");
    expect(septicPrivacy).toContain(
      "vetted local drainage &amp; sewage treatment installers",
    );
    expect(septicPrivacy).toContain("property postcode");
    expect(septicPrivacy).not.toContain("South East");
    expect(septicPrivacy).not.toContain("cleaning");
    expect(septicPrivacy).not.toContain("B2B");

    expect(septicTerms).toContain("indicative project cost ranges");
    expect(septicTerms).toContain("Eligibility &amp; project scope");
    expect(septicTerms).not.toContain("TUPE");
    expect(septicTerms).not.toContain("South East");
    expect(septicTerms).not.toContain("Commercial B2B enquiries only");
    expect(septicTerms).not.toContain("cleaning");
  });

  it("de-overlaps the Jan 26 CleanDesk SLA guide title and links to the specification template", () => {
    const pack = loadLeadgenSite(ROOT, "cleandeskuk");
    const slaGuide = pack.guideMap.get(
      "commercial-office-cleaning-sla-specification-uk",
    );
    expect(slaGuide).toBeTruthy();
    expect(slaGuide.title).toContain("SLA");
    expect(slaGuide.title).toContain("KPI");
    expect(slaGuide.title).toContain("Relief-Cover");
    expect(slaGuide.title.toLowerCase()).not.toContain("specification");

    const html = renderLeadgenGuidePage({
      pack,
      guide: slaGuide,
      basePath: "",
      origin: "https://cleandeskuk.co.uk",
      now: new Date("2027-01-27T12:00:00Z"),
    });
    expect(html).toContain('/guides/office-cleaning-specification-template/"');
  });

  it("supports optional Desk-protected IndexNow ping and hides button when unconfigured", async () => {
    const pack = loadLeadgenSite(ROOT, "cleandeskuk");
    const deskWithoutKey = renderLeadgenDeskPage({
      pack,
      basePath: "",
      origin: "https://cleandeskuk.co.uk",
    });
    expect(deskWithoutKey).not.toContain("data-desk-indexnow");

    const packWithKey = {
      ...pack,
      site: { ...pack.site, indexNowKey: "cd-live-indexnow-key-2027" },
    };
    const deskWithKey = renderLeadgenDeskPage({
      pack: packWithKey,
      basePath: "",
      origin: "https://cleandeskuk.co.uk",
    });
    expect(deskWithKey).toContain("data-desk-indexnow");

    const fetchCalls = [];
    const mockFetch = async (url, opts) => {
      fetchCalls.push({ url, opts, body: JSON.parse(opts.body) });
      return { ok: true, status: 202 };
    };

    const appNoKey = express();
    appNoKey.use(express.json());
    appNoKey.use(
      createLeadgenRouter({
        requireDeskAccess: async () => ({
          tenant: {
            tenant_id: "cleandeskuk",
            vertical: "leadgen",
            canonicalHost: "cleandeskuk.co.uk",
          },
        }),
        fetchImpl: mockFetch,
        loadPack: () => pack,
      }),
    );

    await withServer(appNoKey, async (request) => {
      const res = await request("/api/leadgen/desk/indexnow", {
        method: "POST",
        host: "cleandeskuk.co.uk",
      });
      expect(res.status).toBe(200);
      const data = JSON.parse(res.body);
      expect(data.ok).toBe(true);
      expect(data.skipped).toBe(true);
      expect(fetchCalls.length).toBe(0);
    });

    const appWithKey = express();
    appWithKey.use(express.json());
    appWithKey.use(
      createLeadgenRouter({
        requireDeskAccess: async () => ({
          tenant: {
            tenant_id: "cleandeskuk",
            vertical: "leadgen",
            canonicalHost: "cleandeskuk.co.uk",
          },
        }),
        fetchImpl: mockFetch,
        loadPack: () => packWithKey,
        getNow: () => new Date("2027-01-26T12:00:00Z"),
      }),
    );

    await withServer(appWithKey, async (request) => {
      const res = await request("/api/leadgen/desk/indexnow", {
        method: "POST",
        host: "localhost:3100",
      });
      expect(res.status).toBe(200);
      const data = JSON.parse(res.body);
      expect(data.ok).toBe(true);
      expect(data.skipped).toBe(false);
      expect(data.status).toBe(202);
      expect(fetchCalls.length).toBe(1);
      expect(fetchCalls[0].url).toBe("https://api.indexnow.org/indexnow");
      expect(fetchCalls[0].body.host).toBe("cleandeskuk.co.uk");
      expect(fetchCalls[0].body.key).toBe("cd-live-indexnow-key-2027");
      expect(fetchCalls[0].body.keyLocation).toBe(
        "https://cleandeskuk.co.uk/cd-live-indexnow-key-2027.txt",
      );
      expect(fetchCalls[0].body.urlList).toContain(
        "https://cleandeskuk.co.uk/guides/commercial-office-cleaning-sla-specification-uk/",
      );
      expect(fetchCalls[0].body.urlList).not.toContain(
        "https://cleandeskuk.co.uk/guides/washroom-hygiene-consumables-duty-of-care-uk-offices/",
      );
    });
  });

  it("shows amber empty-queue badge in /desk/ and fires deduped auto-IndexNow + one-time owner alert when scheduled guides unlock", async () => {
    const pack = loadLeadgenSite(ROOT, "cleandeskuk");
    const midQueue = new Date("2027-01-26T12:00:00Z");
    const afterAll = new Date("2027-04-07T12:00:00Z");

    const deskMid = renderLeadgenDeskPage({
      pack,
      basePath: "",
      origin: "https://cleandeskuk.co.uk",
      now: midQueue,
    });
    expect(deskMid).not.toContain("data-desk-queue-empty");

    const deskEmpty = renderLeadgenDeskPage({
      pack,
      basePath: "",
      origin: "https://cleandeskuk.co.uk",
      now: afterAll,
    });
    expect(deskEmpty).toContain("data-desk-queue-empty");
    expect(deskEmpty).toContain("lg-badge-amber");
    expect(deskEmpty).toContain(
      "Guide queue empty — ready to queue next 4–6 guides or check Wave 2 gates",
    );

    const packWithKey = {
      ...pack,
      site: { ...pack.site, indexNowKey: "cd-auto-indexnow-key-2027" },
    };
    const tenant = {
      tenant_id: "cleandeskuk",
      vertical: "leadgen",
      canonicalHost: "cleandeskuk.co.uk",
    };
    const seen = new Set();
    const claimEvent = async (t, k) => {
      const id = `${t}:${k}`;
      if (seen.has(id)) return false;
      seen.add(id);
      return true;
    };
    const fetchCalls = [];
    const mockFetch = async (url, opts) => {
      fetchCalls.push({ url, body: JSON.parse(opts.body) });
      return { ok: true, status: 202 };
    };
    const emails = [];
    const mockSendEmail = async (msg) => {
      emails.push(msg);
      return { ok: true };
    };

    // Mid-queue (Jan 26): auto-pings newly live Jan 5 + Jan 26 guides; queue NOT empty yet
    const r1 = await processLeadgenScheduledGuideEvents({
      tenant,
      pack: packWithKey,
      now: midQueue,
      alertEmailTo: "owner@example.com",
      sendEmail: mockSendEmail,
      fetchImpl: mockFetch,
      claimEvent,
    });
    expect(r1.indexNowPinged).toHaveLength(2);
    expect(r1.queueEmptyAlertSent).toBe(false);
    expect(fetchCalls).toHaveLength(1);
    expect(fetchCalls[0].body.host).toBe("cleandeskuk.co.uk");
    expect(fetchCalls[0].body.urlList).toContain(
      "https://cleandeskuk.co.uk/guides/commercial-office-cleaning-sla-specification-uk/",
    );
    expect(emails).toHaveLength(0);

    // Repeat call at same date: fully deduped (0 new IndexNow pings, 0 emails)
    const r2 = await processLeadgenScheduledGuideEvents({
      tenant,
      pack: packWithKey,
      now: midQueue,
      alertEmailTo: "owner@example.com",
      sendEmail: mockSendEmail,
      fetchImpl: mockFetch,
      claimEvent,
    });
    expect(r2.indexNowPinged).toHaveLength(0);
    expect(fetchCalls).toHaveLength(1);
    expect(emails).toHaveLength(0);

    // After last scheduled guide unlocks (Apr 1): auto-pings remaining 3 guides + sends ONE empty-queue alert
    const r3 = await processLeadgenScheduledGuideEvents({
      tenant,
      pack: packWithKey,
      now: afterAll,
      alertEmailTo: "owner@example.com",
      sendEmail: mockSendEmail,
      fetchImpl: mockFetch,
      claimEvent,
    });
    expect(r3.indexNowPinged).toHaveLength(3);
    expect(r3.queueEmptyAlertSent).toBe(true);
    expect(fetchCalls).toHaveLength(2);
    expect(emails).toHaveLength(1);
    expect(emails[0].subject).toContain("Guide queue empty");
    expect(emails[0].body).toContain("https://cleandeskuk.co.uk/desk/");

    // Repeat call after queue empty: deduped (no second owner email, no second IndexNow ping)
    const r4 = await processLeadgenScheduledGuideEvents({
      tenant,
      pack: packWithKey,
      now: afterAll,
      alertEmailTo: "owner@example.com",
      sendEmail: mockSendEmail,
      fetchImpl: mockFetch,
      claimEvent,
    });
    expect(r4.indexNowPinged).toHaveLength(0);
    expect(r4.queueEmptyAlertSent).toBe(false);
    expect(fetchCalls).toHaveLength(2);
    expect(emails).toHaveLength(1);

    // Transient provider failures release claims so the next visit retries cleanly
    const retrySeen = new Set();
    const retryClaim = async (t, k) => {
      const id = `${t}:${k}`;
      if (retrySeen.has(id)) return false;
      retrySeen.add(id);
      return true;
    };
    const retryRelease = async (t, k) => {
      retrySeen.delete(`${t}:${k}`);
    };
    const failRes = await processLeadgenScheduledGuideEvents({
      tenant,
      pack: packWithKey,
      now: afterAll,
      alertEmailTo: "owner@example.com",
      sendEmail: async () => ({ sent: false, reason: "resend_500" }),
      fetchImpl: async () => ({ ok: false, status: 503 }),
      claimEvent: retryClaim,
      releaseEvent: retryRelease,
    });
    expect(failRes.indexNowPinged).toHaveLength(0);
    expect(failRes.queueEmptyAlertSent).toBe(false);

    const retryOk = await processLeadgenScheduledGuideEvents({
      tenant,
      pack: packWithKey,
      now: afterAll,
      alertEmailTo: "owner@example.com",
      sendEmail: async () => ({ sent: true }),
      fetchImpl: async () => ({ ok: true, status: 202 }),
      claimEvent: retryClaim,
      releaseEvent: retryRelease,
    });
    expect(retryOk.indexNowPinged).toHaveLength(5);
    expect(retryOk.queueEmptyAlertSent).toBe(true);
  });

  it("loads Hub #2 (SepticCheck UK), validates 10 distinct rural counties, GBR calculator, SSR isolation, and homeowner enquiries", async () => {
    const pack = loadLeadgenSite(ROOT, "septiccheckuk");
    expect(pack.site.brandName).toBe("SepticCheck UK");
    expect(pack.site.b2bOnly).toBe(false);
    expect(pack.site.calculatorType).toBe("septic-gbr");
    expect(pack.locations).toHaveLength(10);
    expect(pack.liveRegions.map((r) => r.slug)).toEqual(["south-east-rural"]);
    expect(pack.plannedRegions).toHaveLength(4);

    const uniqueness = validateLocationUniqueness(pack.locations);
    expect(uniqueness.ok).toBe(true);

    // Explicit outward postcode ranges like "OX1–OX29" match live postcodes
    expect(
      isEnquiryInLiveRegion({
        pack,
        locationSlug: "oxfordshire",
        postcode: "OX7 5AA",
      }),
    ).toBe(true);
    expect(
      isEnquiryInLiveRegion({
        pack,
        locationSlug: "uk",
        postcode: "EX1 1AA",
      }),
    ).toBe(false);

    const day1 = new Date("2026-12-15T12:00:00Z");
    expect(getLiveGuides(pack.guides, day1)).toHaveLength(5);
    expect(getScheduledGuides(pack.guides, day1)).toHaveLength(5);

    // GBR calculator behaviour
    const watercourse = runLeadgenCalculator(
      "septic-gbr",
      {
        bedrooms: 4,
        dischargeType: "watercourse",
        tankAge: "pre-2000",
        groundType: "clay",
        projectScope: "full-stp-upgrade",
      },
      { projectLow: 9800, projectHigh: 18200 },
    );
    expect(watercourse.ok).toBe(true);
    expect(watercourse.complianceStatus).toBe("action-required");
    expect(watercourse.recommendedPe).toBe(6);
    expect(watercourse.estimate.unit).toBe("project");
    expect(watercourse.estimate.low).toBeGreaterThan(10000);

    const compliant = runLeadgenCalculator("septic-gbr", {
      bedrooms: 6,
      dischargeType: "drainage-field",
      tankAge: "post-2015",
      groundType: "permeable",
      projectScope: "survey-inspection",
    });
    expect(compliant.ok).toBe(true);
    expect(compliant.complianceStatus).toBe("likely-compliant");
    expect(compliant.recommendedPe).toBe(8);
    expect(compliant.estimate.low).toBe(350);
    expect(compliant.estimate.high).toBe(750);

    const soakawayPit = runLeadgenCalculator("septic-gbr", {
      bedrooms: 4,
      dischargeType: "soakaway-pit",
      tankAge: "post-2015",
      groundType: "permeable",
      projectScope: "full-stp-upgrade",
    });
    expect(soakawayPit.complianceStatus).toBe("action-required");
    expect(soakawayPit.complianceDetail).toContain(
      "never into an old soakaway pit",
    );

    const unverifiedField = runLeadgenCalculator("septic-gbr", {
      bedrooms: 4,
      dischargeType: "drainage-field",
      tankAge: "unknown",
      groundType: "unknown",
      projectScope: "full-stp-upgrade",
    });
    expect(unverifiedField.complianceStatus).toBe("survey-recommended");

    const newerCesspoolUnknownSoil = runLeadgenCalculator("septic-gbr", {
      bedrooms: 4,
      dischargeType: "cesspool",
      tankAge: "post-2015",
      groundType: "unknown",
      projectScope: "full-stp-upgrade",
    });
    expect(newerCesspoolUnknownSoil.complianceStatus).toBe("likely-compliant");

    expect(
      isEnquiryInLiveRegion({
        pack,
        locationSlug: "essex",
        postcode: "CO10 9QZ",
      }),
    ).toBe(false);

    // Homeowner validation without companyName + email formatting
    const valid = validateLeadgenEnquiry(
      {
        contactName: "Claire Bennett",
        email: "claire.bennett@gmail.com",
        phone: "07700 900123",
        postcode: "OX7 5AA",
        locationSlug: "oxfordshire",
        timeframe: "within-30-days",
        situation: "buying-or-selling",
        preferredContact: "email-first",
        gdprConsent: true,
        calculator: {
          bedrooms: 4,
          dischargeType: "watercourse",
          tankAge: "pre-2000",
          groundType: "clay",
          projectScope: "full-stp-upgrade",
        },
      },
      {
        site: pack.site,
        location: pack.locationMap.get("oxfordshire"),
      },
    );
    expect(valid.ok).toBe(true);
    expect(valid.enquiry.company_name).toBe("");

    const ownerMail = formatOwnerAlertEmail({
      site: pack.site,
      enquiry: { ...valid.enquiry, id: "sept-1" },
      deskUrl: "https://septiccheckuk.co.uk/desk/",
    });
    expect(ownerMail.body).toContain("4 bedrooms (recommended 6 PE system)");
    expect(ownerMail.body).toContain("Watercourse / ditch / stream");

    const buyerMail = formatBuyerConfirmationEmail({
      site: pack.site,
      enquiry: { ...valid.enquiry, id: "sept-1" },
      outOfRegionNotice: null,
    });
    expect(buyerMail.body).toContain("SepticCheck UK");
    expect(buyerMail.body.toLowerCase()).not.toContain("sell your details");
    expect(buyerMail.body.toLowerCase()).not.toContain("data broker");
    expect(buyerMail.body.toLowerCase()).not.toContain(
      "billing reconciliation",
    );

    // SSR routing, planned region 404, no CleanDesk/office-cleaning leakage
    const app = express();
    app.use(createLeadgenRouter({ getNow: () => day1 }));
    app.use(
      createSeoRouter({
        publicBaseUrl: "https://septiccheckuk.co.uk",
        getNow: () => day1,
      }),
    );

    const host = "septiccheckuk.co.uk";
    await withServer(app, async (request) => {
      const home = await request("/", { host });
      expect(home.status).toBe(200);
      expect(home.body).toContain(
        "<title>Septic Tank &amp; Sewage Treatment Plant Upgrades UK",
      );
      expect(home.body).toContain('value="oxfordshire"');
      expect(home.body).toContain("SepticCheck UK");
      expect(home.body).toContain("General Binding Rules");
      expect(home.body.toLowerCase()).not.toContain("office cleaning");
      expect(home.body.toLowerCase()).not.toContain("tupe");
      expect(home.body.toLowerCase()).not.toContain("sell your details");
      expect(home.body.toLowerCase()).not.toContain("billing reconciliation");

      const liveRegion = await request("/south-east-rural/", { host });
      expect(liveRegion.status).toBe(200);
      expect(liveRegion.body).toContain("Oxfordshire");

      const plannedRegion = await request("/south-west/", { host });
      expect(plannedRegion.status).toBe(404);

      const county = await request("/areas/oxfordshire/", { host });
      expect(county.status).toBe(200);
      expect(county.body).toContain("Oxford Clay");
      expect(county.body).toContain('value="oxfordshire" selected');
      expect(county.body.toLowerCase()).not.toContain("office cleaning");

      const guidesIdx = await request("/guides/", { host });
      expect(guidesIdx.status).toBe(200);
      expect(guidesIdx.body).toContain("General Binding Rules");
      expect(guidesIdx.body.toLowerCase()).not.toContain("office cleaning");

      const liveGuide = await request(
        "/guides/general-binding-rules-septic-tanks-2026-uk/",
        { host },
      );
      expect(liveGuide.status).toBe(200);
      expect(liveGuide.body).toContain(
        "Since 1 January 2020, the Environment Agency General Binding Rules in England",
      );

      const privacy = await request("/privacy/", { host });
      expect(privacy.status).toBe(200);
      expect(privacy.body).toContain("SepticCheck UK");
      expect(privacy.body.toLowerCase()).not.toContain("tupe");
      expect(privacy.body.toLowerCase()).not.toContain("sell your details");

      const sitemap = await request("/sitemap.xml", { host });
      expect(sitemap.status).toBe(200);
      expect(sitemap.body).toContain("septiccheckuk.co.uk/south-east-rural/");
      expect(sitemap.body).not.toContain("/south-west/");
      expect(sitemap.body).not.toContain(
        "sewage-treatment-plant-running-costs-servicing-uk",
      );
    });
  });

  it("loads Hub #3 (WarmRoof UK) with conservatory-roof calculator, 10 distinct counties, 5+5 guides, Building Regs guidance, and zero leakage", async () => {
    const pack = loadLeadgenSite(ROOT, "warmroofuk");
    expect(pack).toBeTruthy();
    expect(pack.site.brandName).toBe("WarmRoof UK");
    expect(pack.site.calculatorType).toBe("conservatory-roof");
    expect(pack.site.b2bOnly).toBe(false);
    expect(pack.site.estimateUnit).toBe("project");
    expect(pack.locations).toHaveLength(10);
    expect(pack.liveRegions.map((r) => r.slug)).toEqual(["south-east"]);
    expect(pack.plannedRegions).toHaveLength(4);

    const uniqueness = validateLocationUniqueness(pack.locations);
    expect(uniqueness.ok).toBe(true);

    // Postcode range coverage: Kent ME14 is live; Suffolk CO10 & Yorkshire LS1 are Wave 2
    expect(
      isEnquiryInLiveRegion({
        pack,
        locationSlug: "kent",
        postcode: "ME14 1AA",
      }),
    ).toBe(true);
    expect(
      isEnquiryInLiveRegion({
        pack,
        locationSlug: "kent",
        postcode: "TN9 1AA",
      }),
    ).toBe(true);
    expect(
      isEnquiryInLiveRegion({
        pack,
        locationSlug: "essex",
        postcode: "CO10 9QZ",
      }),
    ).toBe(false);
    expect(
      isEnquiryInLiveRegion({
        pack,
        locationSlug: "kent",
        postcode: "LS1 4AP",
      }),
    ).toBe(false);

    // Day-1 vs scheduled guides
    const day1 = new Date("2026-12-20T12:00:00Z");
    const liveGuides = getLiveGuides(pack.guides, day1);
    const scheduledGuides = getScheduledGuides(pack.guides, day1);
    expect(liveGuides).toHaveLength(5);
    expect(scheduledGuides).toHaveLength(5);

    // Conservatory roof calculator: solid tiled vs larger P-shape vs thermal glass
    const tiledEdwardian = runLeadgenCalculator(
      "conservatory-roof",
      {
        conservatoryStyle: "edwardian",
        footprintSqm: 12,
        currentRoof: "polycarbonate",
        roofType: "tiled-warm",
        frameFinish: "plastered-standard",
      },
      { projectLow: 6200, projectHigh: 9600 },
    );
    expect(tiledEdwardian.ok).toBe(true);
    expect(tiledEdwardian.buildingRegsStatus).toBe("regs-required");
    expect(tiledEdwardian.estimate.unit).toBe("project");
    expect(tiledEdwardian.estimate.low).toBe(6200);
    expect(tiledEdwardian.estimate.high).toBe(9600);

    const largePShape = runLeadgenCalculator(
      "conservatory-roof",
      {
        conservatoryStyle: "p-shape",
        footprintSqm: 20,
        currentRoof: "leaking-damaged",
        roofType: "tiled-velux",
        frameFinish: "frame-upgrade",
      },
      { projectLow: 6200, projectHigh: 9600 },
    );
    expect(largePShape.estimate.low).toBeGreaterThan(
      tiledEdwardian.estimate.high,
    );
    expect(largePShape.buildingRegsDetail).toContain("structural load check");

    const thermalGlass = runLeadgenCalculator(
      "conservatory-roof",
      {
        conservatoryStyle: "lean-to",
        footprintSqm: 9,
        currentRoof: "polycarbonate",
        roofType: "thermal-glass",
        frameFinish: "plastered-standard",
      },
      { projectLow: 6200, projectHigh: 9600 },
    );
    expect(thermalGlass.buildingRegsStatus).toBe("likely-exempt");
    expect(thermalGlass.inputs.frameFinish).toBe("glass-swap");
    expect(thermalGlass.estimate.low).toBeLessThan(tiledEdwardian.estimate.low);

    const largeGlassOver30 = runLeadgenCalculator(
      "conservatory-roof",
      {
        conservatoryStyle: "p-shape",
        footprintSqm: 32,
        currentRoof: "polycarbonate",
        roofType: "thermal-glass",
        frameFinish: "plastered-standard",
      },
      { projectLow: 6200, projectHigh: 9600 },
    );
    expect(largeGlassOver30.buildingRegsStatus).toBe("regs-required");
    expect(largeGlassOver30.buildingRegsHeadline).toContain("over 30 m²");

    const glassOwnerMail = formatOwnerAlertEmail({
      site: pack.site,
      enquiry: {
        id: "wr-glass",
        contact_name: "Helen Reed",
        email: "helen@example.co.uk",
        phone: "07700 900789",
        postcode: "TN9 1AA",
        location_slug: "kent",
        timeframe: "within-30-days",
        estimate_low: thermalGlass.estimate.low,
        estimate_high: thermalGlass.estimate.high,
        calculator_payload: thermalGlass.inputs,
      },
      deskUrl: "https://warmroofuk.co.uk/desk/",
    });
    expect(glassOwnerMail.body).toContain("thermal glass swap");
    expect(glassOwnerMail.body.toLowerCase()).not.toContain(
      "plastered ceiling",
    );

    // Homeowner validation without companyName + email formatting
    const valid = validateLeadgenEnquiry(
      {
        contactName: "David Parker",
        email: "david.parker@gmail.com",
        phone: "07700 900456",
        postcode: "ME14 1AA",
        locationSlug: "kent",
        timeframe: "within-30-days",
        situation: "too-hot-cold",
        preferredContact: "email-first",
        gdprConsent: true,
        calculator: {
          conservatoryStyle: "victorian",
          footprintSqm: 16,
          currentRoof: "polycarbonate",
          roofType: "tiled-velux",
          frameFinish: "plastered-standard",
        },
      },
      {
        site: pack.site,
        location: pack.locationMap.get("kent"),
      },
    );
    expect(valid.ok).toBe(true);
    expect(valid.enquiry.company_name).toBe("");

    const ownerMail = formatOwnerAlertEmail({
      site: pack.site,
      enquiry: { ...valid.enquiry, id: "wr-1" },
      deskUrl: "https://warmroofuk.co.uk/desk/",
    });
    expect(ownerMail.body).toContain("Victorian, approx. 16 m²");
    expect(ownerMail.body).toContain("Velux windows");

    const buyerMail = formatBuyerConfirmationEmail({
      site: pack.site,
      enquiry: { ...valid.enquiry, id: "wr-1" },
      outOfRegionNotice: null,
    });
    expect(buyerMail.body).toContain("WarmRoof UK");
    expect(buyerMail.body.toLowerCase()).not.toContain("sell your details");
    expect(buyerMail.body.toLowerCase()).not.toContain("data broker");
    expect(buyerMail.body.toLowerCase()).not.toContain(
      "billing reconciliation",
    );

    // SSR routing, planned region 404, zero leakage from Hubs #1 & #2
    const app = express();
    app.use(createLeadgenRouter({ getNow: () => day1 }));
    app.use(
      createSeoRouter({
        publicBaseUrl: "https://warmroofuk.co.uk",
        getNow: () => day1,
      }),
    );

    const host = "warmroofuk.co.uk";
    await withServer(app, async (request) => {
      const home = await request("/", { host });
      expect(home.status).toBe(200);
      expect(home.body).toContain(
        "<title>Conservatory Roof Replacement Cost Calculator UK",
      );
      expect(home.body).toContain('value="kent"');
      expect(home.body).toContain("WarmRoof UK");
      expect(home.body).toContain("Building Regulations");
      expect(home.body).not.toContain("[object Object]");
      expect(home.body.toLowerCase()).not.toContain("office cleaning");
      expect(home.body.toLowerCase()).not.toContain("tupe");
      expect(home.body.toLowerCase()).not.toContain("septic");
      expect(home.body.toLowerCase()).not.toContain("sell your details");
      expect(home.body.toLowerCase()).not.toContain("billing reconciliation");

      const liveRegion = await request("/south-east/", { host });
      expect(liveRegion.status).toBe(200);
      expect(liveRegion.body).toContain("Kent");
      expect(liveRegion.body).toContain("Hertfordshire");

      const plannedRegion = await request("/south-west/", { host });
      expect(plannedRegion.status).toBe(404);

      const county = await request("/areas/kent/", { host });
      expect(county.status).toBe(200);
      expect(county.body).toContain("Maidstone");
      expect(county.body).toContain("£6,600 – £8,400");
      expect(county.body).toContain('value="kent" selected');
      expect(county.body.toLowerCase()).not.toContain("office cleaning");
      expect(county.body.toLowerCase()).not.toContain("septic");

      const guidesIdx = await request("/guides/", { host });
      expect(guidesIdx.status).toBe(200);
      expect(guidesIdx.body).toContain(
        "Conservatory Warm-Roof Replacement Costs",
      );

      const liveGuide = await request(
        "/guides/conservatory-warm-roof-cost-uk-2026/",
        { host },
      );
      expect(liveGuide.status).toBe(200);
      expect(liveGuide.body).toContain(
        "Across the UK in 2026/27, replacing a standard 4m × 3m",
      );

      const futureGuide = await request(
        "/guides/velux-roof-windows-solid-conservatory-roof-guide/",
        { host },
      );
      expect(futureGuide.status).toBe(404);

      const privacy = await request("/privacy/", { host });
      expect(privacy.status).toBe(200);
      expect(privacy.body).toContain("WarmRoof UK");
      expect(privacy.body.toLowerCase()).not.toContain("tupe");
      expect(privacy.body.toLowerCase()).not.toContain("septic");
      expect(privacy.body.toLowerCase()).not.toContain("sell your details");

      const terms = await request("/terms/", { host });
      expect(terms.status).toBe(200);
      expect(terms.body).toContain("WarmRoof UK");

      const sitemap = await request("/sitemap.xml", { host });
      expect(sitemap.status).toBe(200);
      expect(sitemap.body).toContain("warmroofuk.co.uk/south-east/");
      expect(sitemap.body).not.toContain("/south-west/");
      expect(sitemap.body).not.toContain(
        "velux-roof-windows-solid-conservatory-roof-guide",
      );
    });
  });

  it("renders WarmRoof custom UI & region strings, removes Lead Matching from public JSON-LD, and applies per-hub themes & inline SVGs across all 3 hubs", () => {
    const cleanPack = loadLeadgenSite(ROOT, "cleandeskuk");
    const septicPack = loadLeadgenSite(ROOT, "septiccheckuk");
    const warmPack = loadLeadgenSite(ROOT, "warmroofuk");

    const cleanHome = renderLeadgenHome({
      pack: cleanPack,
      basePath: "",
      origin: "https://cleandeskuk.co.uk",
      now: new Date("2026-12-19T12:00:00Z"),
    });
    const septicHome = renderLeadgenHome({
      pack: septicPack,
      basePath: "",
      origin: "https://septiccheckuk.co.uk",
      now: new Date("2026-12-19T12:00:00Z"),
    });
    const warmHome = renderLeadgenHome({
      pack: warmPack,
      basePath: "",
      origin: "https://warmroofuk.co.uk",
      now: new Date("2026-12-19T12:00:00Z"),
    });
    const warmRegion = renderLeadgenRegionPage({
      pack: warmPack,
      region: warmPack.site.regions.find((r) => r.slug === "south-east"),
      basePath: "",
      origin: "https://warmroofuk.co.uk",
    });
    const warmGuides = renderLeadgenGuidesIndex({
      pack: warmPack,
      basePath: "",
      origin: "https://warmroofuk.co.uk",
      now: new Date("2026-12-19T12:00:00Z"),
    });
    const warmGuide = renderLeadgenGuidePage({
      pack: warmPack,
      guide: warmPack.guides[0],
      basePath: "",
      origin: "https://warmroofuk.co.uk",
    });
    const warmDesk = renderLeadgenDeskPage({
      pack: warmPack,
      basePath: "",
      origin: "https://warmroofuk.co.uk",
      now: new Date("2026-12-19T12:00:00Z"),
    });

    // 1. WarmRoof custom UI & region keys render instead of fallbacks
    expect(warmHome).toContain("UK Conservatory Roof Replacement Calculator");
    expect(warmHome).toContain(
      "United Kingdom Conservatory Roof Replacement Cost Calculator",
    );
    expect(warmHome).toContain(
      "See straight away whether Building Control sign-off and a structural load check of your existing window frames are required.",
    );
    expect(warmGuide).toContain("Local Conservatory Roof Replacement Guides");
    expect(warmRegion).toContain(
      "Conservatory Warm-Roof Replacement South East England — 2026/27 Costs | WarmRoof UK",
    );
    expect(warmRegion).toContain(
      "Realistic installed pricing, Building Regulations sign-off guidance, and vetted local conservatory roof installers across 10 South East commuter and coastal counties.",
    );
    expect(warmRegion).toContain("£6,200–£9,600");
    expect(warmGuides).toContain("UK Conservatory Warm-Roof Guides");
    expect(warmGuides).toContain(
      "Practical homeowner guides on 2026/27 warm-roof replacement costs",
    );
    expect(warmGuide).toContain(
      "See realistic 2026/27 UK installed cost ranges for Lean-To, Edwardian, Victorian, and Gable roofs",
    );
    expect(warmDesk).toContain("Protected owner Lead Desk for WarmRoof UK");
    expect(warmDesk).toContain("data-desk-test-digest");

    // 2. Zero "Lead Matching" in public JSON-LD across all 3 hubs
    for (const html of [cleanHome, septicHome, warmHome, warmRegion]) {
      const ldMatches = [
        ...html.matchAll(
          /<script type="application\/ld\+json">([\s\S]*?)<\/script>/g,
        ),
      ].map((m) => m[1]);
      expect(ldMatches.length).toBeGreaterThan(0);
      for (const jsonStr of ldMatches) {
        expect(jsonStr).not.toContain("Lead Matching");
      }
    }
    expect(septicHome).toContain(
      "Off-Mains Drainage & Sewage Treatment Quote Comparison",
    );
    expect(warmHome).toContain(
      "Conservatory Roof Replacement Quote Comparison",
    );

    // 3. Per-hub theme CSS variables, SepticCheck inline SVG compliance diagram, WarmRoof style SVG picker & optional heroImage
    expect(cleanHome).toContain("--lg-navy:#0f2136");
    expect(cleanHome).toContain("--lg-accent:#1d4ed8");
    expect(septicHome).toContain("--lg-navy:#102a24");
    expect(septicHome).toContain("--lg-accent:#0d7a5f");
    expect(warmHome).toContain("--lg-navy:#1f2428");
    expect(warmHome).toContain("--lg-accent:#b45309");

    expect(septicHome).toContain("NON-COMPLIANT (GBR 2020)");
    expect(septicHome).toContain("BS EN 12566-3");
    expect(septicHome).toContain("BS 6297");

    expect(warmHome).toContain('data-roof-style-btn="lean-to"');
    expect(warmHome).toContain('data-roof-style-btn="edwardian"');
    expect(warmHome).toContain('data-roof-style-btn="victorian"');
    expect(warmHome).toContain('data-roof-style-btn="gable"');
    expect(warmHome).toContain('data-roof-style-btn="p-shape"');

    const warmWithHero = renderLeadgenHome({
      pack: {
        ...warmPack,
        site: {
          ...warmPack.site,
          heroImage: {
            src: "/leadgen-assets/warmroof-hero.webp",
            alt: "Tiled conservatory warm roof exterior",
            width: 800,
            height: 520,
          },
        },
      },
      basePath: "",
      origin: "https://warmroofuk.co.uk",
      now: new Date("2026-12-19T12:00:00Z"),
    });
    expect(warmWithHero).toContain('src="/leadgen-assets/warmroof-hero.webp"');
    expect(warmWithHero).toContain('width="800" height="520"');
  });

  it("formats weekly portfolio owner digest, enforces ISO-week dedupe, retries on mail failure, and authenticates the cron endpoint", async () => {
    const monday = new Date("2026-12-21T08:05:00Z");
    const weekKey = getIsoWeekKey(monday);
    expect(weekKey).toBe("2026-W52");

    const formatted = formatWeeklyLeadgenDigest({
      weekKey,
      generatedAt: "2026-12-21",
      hubs: [
        {
          tenantId: "cleandeskuk",
          brandName: "CleanDesk UK",
          domain: "cleandeskuk.co.uk",
          enquiriesThisWeek: 5,
          enquiriesTotal: 14,
          organicThisWeek: 3,
          paidThisWeek: 2,
          billedThisWeekGbp: 225,
          unforwardedOver24h: 1,
          areasMissingPartners: ["guildford"],
          liveGuidesCount: 5,
          scheduledGuidesCount: 5,
          nextPublishAt: "2027-01-05",
          deskUrl: "https://cleandeskuk.co.uk/desk/",
        },
        {
          tenantId: "warmroofuk",
          brandName: "WarmRoof UK",
          domain: "warmroofuk.co.uk",
          enquiriesThisWeek: 2,
          enquiriesTotal: 2,
          organicThisWeek: 2,
          paidThisWeek: 0,
          billedThisWeekGbp: 0,
          unforwardedOver24h: 0,
          areasMissingPartners: [],
          liveGuidesCount: 10,
          scheduledGuidesCount: 0,
          nextPublishAt: null,
          deskUrl: "https://warmroofuk.co.uk/desk/",
        },
      ],
    });

    expect(formatted.subject).toContain("2026-W52");
    expect(formatted.subject).toContain("7 enquiries");
    expect(formatted.needsActionCount).toBe(3);
    expect(formatted.body).toContain("CleanDesk UK (cleandeskuk.co.uk)");
    expect(formatted.body).toContain("3 organic · 2 paid/Bing");
    expect(formatted.body).toContain("£225");
    expect(formatted.body).toContain("unforwarded >24h");
    expect(formatted.body).toContain(
      "Areas with enquiries but 0 active partners: guildford",
    );
    expect(formatted.body).toContain("Guide queue empty (0 scheduled)");
    expect(formatted.body).toContain("next: 2027-01-05");

    // ISO-week dedupe + failure claim release
    const claims = new Set();
    const claimEvent = async (tenantId, key) => {
      const k = `${tenantId}:${key}`;
      if (claims.has(k)) return false;
      claims.add(k);
      return true;
    };
    const releaseEvent = async (tenantId, key) => {
      claims.delete(`${tenantId}:${key}`);
    };
    const sentMails = [];
    let shouldFail = true;
    const sendEmail = async (mail) => {
      if (shouldFail) return { sent: false, error: "SMTP temporary error" };
      sentMails.push(mail);
      return { sent: true };
    };
    const stubStats = async () => ({
      enquiriesThisWeek: 1,
      enquiriesTotal: 3,
      organicThisWeek: 1,
      paidThisWeek: 0,
      billedThisWeekGbp: 75,
      unforwardedOver24h: 0,
      areasMissingPartners: [],
    });

    // First attempt fails -> releases claim
    const first = await runWeeklyLeadgenDigest({
      now: monday,
      alertEmailTo: "owner@example.co.uk",
      sendEmail,
      claimEvent,
      releaseEvent,
      loadHubStats: stubStats,
    });
    expect(first.ok).toBe(false);
    expect(first.sent).toBe(false);
    expect(claims.size).toBe(0);

    // Retry succeeds -> claims 2026-W52 and covers all 3 live leadgen hubs
    shouldFail = false;
    const second = await runWeeklyLeadgenDigest({
      now: monday,
      alertEmailTo: "owner@example.co.uk",
      sendEmail,
      claimEvent,
      releaseEvent,
      loadHubStats: stubStats,
    });
    expect(second.ok).toBe(true);
    expect(second.sent).toBe(true);
    expect(second.hubCount).toBe(3);
    expect(sentMails).toHaveLength(1);
    expect(sentMails[0].body).toContain("CleanDesk UK");
    expect(sentMails[0].body).toContain("SepticCheck UK");
    expect(sentMails[0].body).toContain("WarmRoof UK");

    // Duplicate call in the same ISO week is skipped
    const third = await runWeeklyLeadgenDigest({
      now: monday,
      alertEmailTo: "owner@example.co.uk",
      sendEmail,
      claimEvent,
      releaseEvent,
      loadHubStats: stubStats,
    });
    expect(third.ok).toBe(true);
    expect(third.sent).toBe(false);
    expect(third.skipped).toBe(true);
    expect(sentMails).toHaveLength(1);

    // Regional enquiry covered by a county partner is NOT flagged as missing partners
    const warmPackForPartners = loadLeadgenSite(ROOT, "warmroofuk");
    expect(
      computeAreasMissingPartners({
        enquiryAreas: ["south-east", "kent", "surrey"],
        activePartners: [{ locations: ["kent"] }],
        pack: warmPackForPartners,
      }),
    ).toEqual(["surrey"]);

    // DB read failure propagates before claiming the weekly event
    await expect(
      runWeeklyLeadgenDigest({
        now: monday,
        alertEmailTo: "owner@example.co.uk",
        sendEmail,
        claimEvent,
        releaseEvent,
        loadHubStats: async () => {
          throw new Error("DB connection lost");
        },
      }),
    ).rejects.toThrow("DB connection lost");

    // Non-admin Desk test-digest scopes strictly to the active tenant (no cross-tenant leakage)
    const siteOnlyApp = express();
    siteOnlyApp.use(express.json());
    siteOnlyApp.use(
      createLeadgenRouter({
        requireDeskAccess: async () => ({
          tenant: {
            tenant_id: "warmroofuk",
            vertical: "leadgen",
            canonicalHost: "warmroofuk.co.uk",
            leadgen: { slug: "warmroofuk" },
          },
          role: "coach",
        }),
        submissionLimiter: (_req, _res, next) => next(),
        alertEmailTo: "owner@example.co.uk",
        sendEmail,
        claimEvent,
        releaseEvent,
        loadHubStats: stubStats,
        getNow: () => monday,
        enableWeeklyDigestScheduler: false,
      }),
    );
    await withServer(siteOnlyApp, async (request) => {
      const siteRes = await request("/api/leadgen/desk/test-digest", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({}),
      });
      expect(siteRes.status).toBe(200);
      const siteJson = JSON.parse(siteRes.body);
      expect(siteJson.ok).toBe(true);
      expect(siteJson.hubCount).toBe(1);
    });

    // Cron HTTP endpoint enforces secret auth
    const prevCronSecret = process.env.CRON_SECRET;
    process.env.CRON_SECRET = "test-cron-secret-1234";
    const app = express();
    app.use(express.json());
    app.use(
      createLeadgenRouter({
        requireDeskAccess: async (_req, res) => {
          res.status(401).json({ error: "Unauthorized" });
          return null;
        },
        submissionLimiter: (_req, _res, next) => next(),
        alertEmailTo: "owner@example.co.uk",
        sendEmail,
        claimEvent,
        releaseEvent,
        loadHubStats: stubStats,
        getNow: () => monday,
        enableWeeklyDigestScheduler: false,
      }),
    );

    try {
      await withServer(app, async (request) => {
        const unauth = await request("/api/leadgen/cron/weekly-digest", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({}),
        });
        expect(unauth.status).toBe(401);

        const authed = await request("/api/leadgen/cron/weekly-digest", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "x-cron-secret": "test-cron-secret-1234",
          },
          body: JSON.stringify({ force: true }),
        });
        expect(authed.status).toBe(200);
        const json = JSON.parse(authed.body);
        expect(json.ok).toBe(true);
        expect(json.sent).toBe(true);
        expect(json.hubCount).toBe(3);
      });
    } finally {
      if (prevCronSecret === undefined) delete process.env.CRON_SECRET;
      else process.env.CRON_SECRET = prevCronSecret;
    }
  });

  it("formats and sends optional CallMeBot WhatsApp lead alerts non-blockingly", async () => {
    const msg = formatOwnerWhatsappAlert({
      site: { brandName: "CleanDesk UK", calculatorType: "office-cleaning" },
      enquiry: {
        lead_score: 88,
        location_slug: "reading",
        postcode: "RG1 3EU",
        estimate_low: 650,
        estimate_high: 890,
        contact_name: "Jane Doe",
        company_name: "Thames Valley Tech",
        phone: "07700900123",
        email: "jane@thamesvalleytech.co.uk",
      },
      refId: "CD-1234",
      deskUrl: "https://cleandeskuk.co.uk/desk/",
    });
    expect(msg).toContain("New CleanDesk UK lead [CD-1234]");
    expect(msg).toContain("Area: reading | Score: 88/100");
    expect(msg).toContain("Est: £650–£890/mo");
    expect(msg).toContain("Open Lead Desk: https://cleandeskuk.co.uk/desk/");
    expect(msg).not.toContain("Jane Doe");
    expect(msg).not.toContain("Thames Valley Tech");
    expect(msg).not.toContain("07700900123");
    expect(msg).not.toContain("jane@thamesvalleytech.co.uk");
    expect(msg).not.toContain("RG1 3EU");

    const skipped = await sendCallMeBotWhatsApp({
      phone: "",
      apikey: "abc",
      text: "hello",
    });
    expect(skipped).toEqual({ sent: false, skipped: true });

    const calls = [];
    const okRes = await sendCallMeBotWhatsApp({
      phone: "+44 7700-900123",
      apikey: "secret123",
      text: "New lead",
      fetchImpl: async (url, opts) => {
        calls.push({ url, opts });
        return { ok: true, status: 200, text: async () => "Message queued." };
      },
    });
    expect(okRes).toEqual({ sent: true, status: 200 });
    expect(calls).toHaveLength(1);
    const parsed = new URL(calls[0].url);
    expect(parsed.origin + parsed.pathname).toBe(
      "https://api.callmebot.com/whatsapp.php",
    );
    expect(parsed.searchParams.get("phone")).toBe("+447700900123");
    expect(parsed.searchParams.get("apikey")).toBe("secret123");
    expect(parsed.searchParams.get("text")).toBe("New lead");

    const invalidKeyRes = await sendCallMeBotWhatsApp({
      phone: "+447700900123",
      apikey: "bad-key",
      text: "New lead",
      fetchImpl: async () => ({
        ok: true,
        status: 201,
        text: async () => "APIKey is invalid.",
      }),
    });
    expect(invalidKeyRes).toEqual({
      sent: false,
      status: 201,
      reason: "callmebot_rejected",
    });

    const failRes = await sendCallMeBotWhatsApp({
      phone: "447700900123",
      apikey: "secret123",
      text: "New lead",
      fetchImpl: async () => ({
        ok: false,
        status: 503,
        text: async () => "Service Unavailable",
      }),
    });
    expect(failRes).toEqual({ sent: false, status: 503, reason: "http_error" });

    const prevPhone = process.env.WHATSAPP_ALERT_PHONE;
    const prevKey = process.env.WHATSAPP_ALERT_APIKEY;
    process.env.WHATSAPP_ALERT_PHONE = "+447700900123";
    process.env.WHATSAPP_ALERT_APIKEY = "test-key-999";

    const whatsappCalls = [];
    const app = express();
    app.use(express.json());
    app.use(
      createLeadgenRouter({
        requireDeskAccess: async () => null,
        submissionLimiter: { check: () => ({ ok: true }) },
        findRecentEnquiry: async () => null,
        insertEnquiry: async (tenantId, enquiry) => ({
          id: "22222222-3333-4444-5555-666666666666",
          tenant_id: tenantId,
          ...enquiry,
        }),
        sendEmail: async () => ({ sent: true }),
        sendWhatsApp: async (payload) => {
          whatsappCalls.push(payload);
          throw new Error("Simulated CallMeBot timeout");
        },
        enableWeeklyDigestScheduler: false,
      }),
    );

    try {
      await withServer(app, async (request) => {
        const res = await request("/api/leadgen/enquiry", {
          method: "POST",
          headers: {
            Host: "cleandeskuk.co.uk",
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            tenant_id: "cleandeskuk",
            locationSlug: "reading",
            premisesType: "office",
            postcode: "RG1 3EU",
            timeframe: "within-30-days",
            companyName: "Thames Valley Tech",
            contactName: "Jane Doe",
            email: "jane@thamesvalleytech.co.uk",
            phone: "07700 900123",
            gdprConsent: true,
            calculator: {
              sizeMode: "desks",
              desks: 25,
              visitsPerWeek: 3,
              washrooms: 2,
              kitchens: 1,
            },
          }),
        });
        expect(res.status).toBe(201);
        expect(whatsappCalls).toHaveLength(1);
        expect(whatsappCalls[0].phone).toBe("+447700900123");
        expect(whatsappCalls[0].apikey).toBe("test-key-999");
        expect(whatsappCalls[0].text).toContain("New CleanDesk UK lead");
        expect(whatsappCalls[0].text).toContain("Area: reading");
        expect(whatsappCalls[0].text).not.toContain("RG1 3EU");
        expect(whatsappCalls[0].text).not.toContain("Jane Doe");
      });
    } finally {
      if (prevPhone === undefined) delete process.env.WHATSAPP_ALERT_PHONE;
      else process.env.WHATSAPP_ALERT_PHONE = prevPhone;
      if (prevKey === undefined) delete process.env.WHATSAPP_ALERT_APIKEY;
      else process.env.WHATSAPP_ALERT_APIKEY = prevKey;
    }
  });

  it("serves dynamic /llms.txt across all 3 UK leadgen hubs with benchmarks and live guides only", async () => {
    const app = express();
    app.use(express.json());
    app.use(
      createLeadgenRouter({
        getNow: () => new Date("2026-12-20T12:00:00Z"),
        db: { query: async () => ({ rows: [] }) },
        sendEmail: async () => ({ sent: true }),
      }),
    );

    await withServer(app, async (request) => {
      const clean = await request("/llms.txt", { host: "cleandeskuk.co.uk" });
      expect(clean.status).toBe(200);
      expect(clean.headers["content-type"]).toContain("text/plain");
      expect(clean.body).toContain("# CleanDesk UK");
      expect(clean.body).toContain("https://cleandeskuk.co.uk/calculator/");
      expect(clean.body).toContain("Reading, Berkshire");
      expect(clean.body).toContain("/hr + VAT");

      const septic = await request("/llms.txt", {
        host: "septiccheckuk.co.uk",
      });
      expect(septic.status).toBe(200);
      expect(septic.body).toContain("# SepticCheck UK");
      expect(septic.body).toContain("https://septiccheckuk.co.uk/calculator/");
      expect(septic.body).toContain("installed");

      const warm = await request("/llms.txt", { host: "warmroofuk.co.uk" });
      expect(warm.status).toBe(200);
      expect(warm.body).toContain("# WarmRoof UK");
      expect(warm.body).toContain("https://warmroofuk.co.uk/calculator/");
      expect(warm.body).toContain("conservatory-warm-roof-cost-uk-2026");
      expect(warm.body).not.toContain(
        "velux-roof-windows-solid-conservatory-roof-guide",
      );
    });
  });
});
