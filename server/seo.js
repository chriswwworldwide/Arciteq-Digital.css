// server/seo.js
// Crawlable storefront pages: pet-safety collection page, niche category
// pages (/:nicheCategorySlug), the admin page gate, per-tenant sitemap.xml
// (products + guides) and robots.txt.

import { resolveTenantFromRequest } from "./tenancy.js";
import fs from "node:fs";
import path from "path";
import { loadTenantsData, loadProductsData, ROOT_DIR } from "./data-files.js";
import { xmlEscape } from "../src/product-utils.js";
import { injectPageSeoHead, titleCaseSlug } from "../src/seo-head.js";
import { tenantGuides, listGuides } from "./guides.js";
import {
  buildLeadgenSitemapPaths,
  getLeadgenSlug,
  loadLeadgenSite,
} from "../src/leadgen-config.js";
import express from "express";

const COLLECTION_HTML = fs.readFileSync(
  path.join(ROOT_DIR, "collection.html"),
  "utf8",
);

const COLLECTION_DESCRIPTIONS = {
  "pet-safety-essentials":
    "Shop pet safety essentials: visibility, anti-loss, and practical safety gear curated for everyday peace of mind.",
  "senior-pet-care":
    "Shop senior pet care essentials: comfort, mobility-friendly routines, and practical non-ingestible support for older pets.",
  "smart-monitoring":
    "Shop smart monitoring tools for pets: practical tracking and monitoring to spot routine changes early and support calm daily care.",
};

function sendCollectionHtml(req, res, tenant, slug) {
  const host = req.get("host");
  const proto =
    req.secure || req.get("x-forwarded-proto") === "https"
      ? "https"
      : req.protocol || "http";
  const canonicalPath = `/${slug}`;
  const canonicalUrl = host
    ? `${proto}://${host}${canonicalPath}`
    : canonicalPath;
  const brand = String(tenant?.seo?.brandName || "Shop");
  const label = titleCaseSlug(slug) || "Collection";
  const title = `${label} | ${brand}`;
  const description =
    COLLECTION_DESCRIPTIONS[String(slug || "").toLowerCase()] ||
    `Browse ${label.toLowerCase()} from ${brand}.`;
  return res
    .type("html")
    .send(
      injectPageSeoHead(COLLECTION_HTML, { title, description, canonicalUrl }),
    );
}

// Live values still owned by server.js, linked in when the router mounts.
const ctx = {};

export function createSeoRouter(deps) {
  Object.assign(ctx, deps);
  const router = express.Router();
  router.get("/pet-safety-essentials", (req, res, next) => {
    try {
      const tenant = resolveTenantFromRequest(req);
      const allowedNiches = Array.isArray(tenant?.catalog?.nicheCategorySlugs)
        ? tenant.catalog.nicheCategorySlugs.map((s) =>
            String(s || "").toLowerCase(),
          )
        : null;
      if (allowedNiches && allowedNiches.length > 0) {
        if (!allowedNiches.includes("pet-safety-essentials")) {
          return res.status(404).type("text/plain").send("Not found");
        }
      }

      return sendCollectionHtml(req, res, tenant, "pet-safety-essentials");
    } catch (err) {
      return next(err);
    }
  });

  router.get("/pet-safety-essentials/", (req, res, next) => {
    try {
      const tenant = resolveTenantFromRequest(req);
      const allowedNiches = Array.isArray(tenant?.catalog?.nicheCategorySlugs)
        ? tenant.catalog.nicheCategorySlugs.map((s) =>
            String(s || "").toLowerCase(),
          )
        : null;
      if (allowedNiches && allowedNiches.length > 0) {
        if (!allowedNiches.includes("pet-safety-essentials")) {
          return res.status(404).type("text/plain").send("Not found");
        }
      }

      return sendCollectionHtml(req, res, tenant, "pet-safety-essentials");
    } catch (err) {
      return next(err);
    }
  });

  router.get("/:nicheCategorySlug", (req, res, next) => {
    try {
      const nicheCategorySlug = String(
        req.params.nicheCategorySlug || "",
      ).trim();
      if (!nicheCategorySlug) return next();
      if (nicheCategorySlug.includes(".")) return next();

      const blocked = new Set([
        "admin",
        "api",
        "guides",
        "themes",
        "images",
        "images2",
        "js",
        "public",
        "data",
        "health",
        "stripe",
        "sitemap.xml",
        "robots.txt",
        "roxjaya",
        "hq",
      ]);
      // Coaching and leadgen site tenants get their own /<site>/ routes — never collections.
      for (const t of loadTenantsData().list) {
        if (t?.vertical === "coaching" || t?.vertical === "leadgen")
          blocked.add(String(t.tenant_id));
      }
      if (blocked.has(nicheCategorySlug.toLowerCase())) return next();

      const tenant = resolveTenantFromRequest(req);
      if (tenant?.vertical === "leadgen") return next();
      const allowedNiches = Array.isArray(tenant?.catalog?.nicheCategorySlugs)
        ? tenant.catalog.nicheCategorySlugs.map((s) =>
            String(s || "").toLowerCase(),
          )
        : null;
      if (allowedNiches && allowedNiches.length > 0) {
        if (!allowedNiches.includes(nicheCategorySlug.toLowerCase())) {
          return res.status(404).type("text/plain").send("Not found");
        }
      }

      return sendCollectionHtml(
        req,
        res,
        tenant,
        nicheCategorySlug.toLowerCase(),
      );
    } catch (err) {
      return next(err);
    }
  });

  router.get("/admin.html", (req, res) => {
    const nodeEnv = String(process.env.NODE_ENV || "").toLowerCase();
    if (nodeEnv === "production") {
      return res.status(404).send("Not found");
    }

    return res.sendFile(path.join(ROOT_DIR, "admin.html"));
  });

  router.get("/sitemap.xml", async (req, res) => {
    try {
      const tenant = resolveTenantFromRequest(req);
      const activeTenantId = String(tenant?.tenant_id || "default");
      const host = req.get("host");
      const proto =
        req.secure || req.get("x-forwarded-proto") === "https"
          ? "https"
          : req.protocol || "http";
      const baseUrl = host
        ? `${proto}://${host}`
        : ctx.publicBaseUrl || "http://localhost:3000";

      if (tenant?.vertical === "leadgen") {
        const pack = loadLeadgenSite(ROOT_DIR, getLeadgenSlug(tenant));
        const now =
          typeof ctx.getNow === "function" ? ctx.getNow() : new Date();
        const urls = buildLeadgenSitemapPaths(pack, now)
          .map((u) => {
            const lastmodXml = u.lastmod
              ? `<lastmod>${xmlEscape(u.lastmod)}</lastmod>`
              : "";
            return `  <url><loc>${xmlEscape(baseUrl + u.path)}</loc>${lastmodXml}<changefreq>${xmlEscape(u.changefreq || "monthly")}</changefreq><priority>${xmlEscape(u.priority || "0.8")}</priority></url>`;
          })
          .join("\n");
        const xml = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls}\n</urlset>`;
        res.set("Content-Type", "application/xml");
        return res.send(xml);
      }
      const allowedNiches = Array.isArray(tenant?.catalog?.nicheCategorySlugs)
        ? tenant.catalog.nicheCategorySlugs.map((s) =>
            String(s || "").toLowerCase(),
          )
        : null;
      const allowedProductTypes = Array.isArray(
        tenant?.catalog?.productTypeSlugs,
      )
        ? tenant.catalog.productTypeSlugs.map((s) =>
            String(s || "").toLowerCase(),
          )
        : null;
      const productsData = loadProductsData();
      const productUrls = (productsData.list || [])
        .filter((p) => String(p?.tenant_id || "default") === activeTenantId)
        .filter((p) => {
          if (!allowedNiches) return true;
          return allowedNiches.includes(
            String(p?.nicheCategory?.slug || "").toLowerCase(),
          );
        })
        .filter((p) => {
          if (!allowedProductTypes) return true;
          return allowedProductTypes.includes(
            String(p?.productType?.slug || "").toLowerCase(),
          );
        })
        .map((p) => {
          const canonicalPath = String(p?.seo?.canonicalPath || "/").replace(
            /^\/+/,
            "/",
          );
          const loc = `${baseUrl}${canonicalPath}`;
          const lastmod = String(p?.updatedAt || p?.createdAt || "").slice(
            0,
            10,
          );
          const lastmodXml = lastmod
            ? `<lastmod>${xmlEscape(lastmod)}</lastmod>`
            : "";
          return `  <url><loc>${xmlEscape(loc)}</loc><changefreq>weekly</changefreq><priority>0.8</priority>${lastmodXml}</url>`;
        })
        .join("\n");
      const tenantStaticPages = Array.isArray(tenant?.seo?.staticPages)
        ? tenant.seo.staticPages
            .map((p) => ({
              path: String(p?.path || "").trim(),
              priority: String(p?.priority || "0.8"),
            }))
            .filter((p) => p.path.startsWith("/"))
        : null;
      const staticUrls = tenantStaticPages || [
        { path: "/", priority: "1.0" },
        { path: "/shop.html", priority: "0.9" },
        { path: "/content/senior-dog-mobility.html", priority: "0.85" },
        { path: "/content/night-walk-safety-for-dogs.html", priority: "0.85" },
        { path: "/content/senior-cat-comfort.html", priority: "0.85" },
        {
          path: "/content/gps-tracker-vs-bluetooth-tag.html",
          priority: "0.85",
        },
        { path: "/content/pet-camera-buying-guide.html", priority: "0.85" },
      ];
      const staticXml = staticUrls
        .map(
          (u) =>
            `  <url><loc>${xmlEscape(baseUrl + u.path)}</loc><changefreq>weekly</changefreq><priority>${xmlEscape(u.priority)}</priority></url>`,
        )
        .join("\n");
      let guideXml = "";
      const guideCfg = tenantGuides(tenant);
      if (guideCfg) {
        try {
          guideXml = (await listGuides(activeTenantId))
            .map((g) => {
              // pg returns JS Dates — String(date).slice(0,10) yields the
              // invalid "Tue Oct 06"; sitemap lastmod must be ISO YYYY-MM-DD
              const d = g.updated_at || g.published_at;
              const dd = d ? new Date(d) : null;
              const lastmod =
                dd && !isNaN(dd) ? dd.toISOString().slice(0, 10) : "";
              return `  <url><loc>${xmlEscape(baseUrl + guideCfg.basePath + g.slug + "/")}</loc><changefreq>monthly</changefreq><priority>0.8</priority><lastmod>${xmlEscape(lastmod)}</lastmod></url>`;
            })
            .join("\n");
        } catch (err) {
          console.error("sitemap guides failed", err);
        }
      }
      const xml = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${staticXml}\n${productUrls}\n${guideXml}\n</urlset>`;
      res.set("Content-Type", "application/xml");
      res.send(xml);
    } catch (err) {
      console.error("sitemap.xml failed", err);
      res.status(500).type("text/plain").send("Failed to generate sitemap");
    }
  });

  router.get("/robots.txt", (req, res) => {
    const tenant = resolveTenantFromRequest(req);
    const host = req.get("host");
    const proto =
      req.secure || req.get("x-forwarded-proto") === "https"
        ? "https"
        : req.protocol || "http";
    const baseUrl = host
      ? `${proto}://${host}`
      : ctx.publicBaseUrl || "http://localhost:3000";
    const lines =
      tenant?.vertical === "leadgen"
        ? [
            "User-agent: *",
            "Allow: /",
            "Disallow: /desk",
            "Disallow: /api",
            "Disallow: /admin",
            "",
            `Sitemap: ${baseUrl}/sitemap.xml`,
          ]
        : [
            "User-agent: *",
            "Allow: /",
            "Disallow: /admin",
            "Disallow: /cart.html",
            "",
            `Sitemap: ${baseUrl}/sitemap.xml`,
          ];
    res.set("Content-Type", "text/plain");
    res.send(lines.join("\n"));
  });
  return router;
}
