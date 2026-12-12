// server/product-pages.js
// Canonical slug-first product pages: /:nicheCategorySlug/:productSlug,
// tenant-scoped, rendered from product.html.

import { resolveTenantFromRequest } from "./tenancy.js";
import { loadProductsData, ROOT_DIR } from "./data-files.js";
import { injectPageSeoHead } from "../src/seo-head.js";
import fs from "node:fs";
import path from "path";
import express from "express";

// Live values still owned by server.js, linked in when the router mounts.
const ctx = {};
const PRODUCT_HTML = fs.readFileSync(
  path.join(ROOT_DIR, "product.html"),
  "utf8",
);

export function createProductPagesRouter(deps) {
  Object.assign(ctx, deps);
  const router = express.Router();
  router.get("/:nicheCategorySlug/:productSlug", (req, res, next) => {
    try {
      const tenant = resolveTenantFromRequest(req);
      const activeTenantId = String(tenant?.tenant_id || "default");

      const nicheCategorySlug = String(req.params.nicheCategorySlug || "");
      const productSlug = String(req.params.productSlug || "");

      if (nicheCategorySlug.toLowerCase() === "admin") return next();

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
      if (
        allowedNiches &&
        allowedNiches.length > 0 &&
        !allowedNiches.includes(nicheCategorySlug.toLowerCase())
      ) {
        return res.status(404).type("text/plain").send("Not found");
      }

      const { list } = loadProductsData();
      const product = list.find((p) => {
        if (String(p?.tenant_id || "default") !== activeTenantId) return false;
        if (String(p?.nicheCategory?.slug || "") !== nicheCategorySlug)
          return false;

        const canonicalSlug = String(p?.seo?.slug || "");
        const legacySlugs = Array.isArray(p?.seo?.legacySlugs)
          ? p.seo.legacySlugs.map(String)
          : [];

        return (
          canonicalSlug === productSlug || legacySlugs.includes(productSlug)
        );
      });

      if (
        product &&
        allowedProductTypes &&
        allowedProductTypes.length > 0 &&
        !allowedProductTypes.includes(
          String(product?.productType?.slug || "").toLowerCase(),
        )
      ) {
        return res.status(404).type("text/plain").send("Not found");
      }

      if (!product) return next();

      const canonicalPath = String(product?.seo?.canonicalPath || "");
      if (canonicalPath && canonicalPath !== req.path) {
        return res.redirect(301, canonicalPath);
      }

      const host = req.get("host");
      const proto =
        req.secure || req.get("x-forwarded-proto") === "https"
          ? "https"
          : req.protocol || "http";
      const targetPath = canonicalPath || req.path;
      const canonicalUrl = host
        ? `${proto}://${host}${targetPath}`
        : targetPath;
      const brand = String(tenant?.seo?.brandName || "PawVigil");
      const rawTitle = String(
        product?.seo?.title || product?.title || product?.name || "Product",
      ).trim();
      const title = rawTitle.toLowerCase().includes(brand.toLowerCase())
        ? rawTitle
        : `${rawTitle} | ${brand}`;
      const description = String(
        product?.seo?.description ||
          product?.shortDescription ||
          product?.description ||
          "",
      ).trim();

      return res
        .type("html")
        .send(
          injectPageSeoHead(PRODUCT_HTML, { title, description, canonicalUrl }),
        );
    } catch (err) {
      return next(err);
    }
  });
  return router;
}
