// server/desk-lock.js
// Password lock for a coach site's Desk. Opt in per tenant with
// `deskLock: true` in data/tenants.json and set the scrypt hash in the
// DESK_PASSWORD_HASH_<SITE> env var (see hashDeskPassword). A signed-in
// browser holds an HttpOnly session cookie; without it the Desk pages
// (data-coach-page="true"), <site>/data/desk/* and the coach planner view
// are refused. Unlocked tenants are untouched.

import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { ipKeyGenerator, rateLimit } from "express-rate-limit";

const SESSION_DAYS = 30;
const DAY_MS = 24 * 60 * 60 * 1000;

function safeEqual(a, b) {
  const x = Buffer.from(String(a));
  const y = Buffer.from(String(b));
  return x.length === y.length && crypto.timingSafeEqual(x, y);
}

export function hashDeskPassword(
  password,
  salt = crypto.randomBytes(16).toString("hex"),
) {
  const hash = crypto.scryptSync(String(password), salt, 32).toString("hex");
  return `scrypt$${salt}$${hash}`;
}

export function verifyDeskPassword(password, stored) {
  const [alg, salt, hash] = String(stored || "").split("$");
  if (alg !== "scrypt" || !salt || !/^[0-9a-f]{64}$/.test(hash || ""))
    return false;
  const got = crypto.scryptSync(String(password), salt, 32);
  return crypto.timingSafeEqual(got, Buffer.from(hash, "hex"));
}

export const passwordEnvName = (site) =>
  `DESK_PASSWORD_HASH_${String(site)
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, "_")}`;
export const sessionCookieName = (site) => `desk_${site}`;
export const hintCookieName = (site) => `desk_${site}_on`;

const sign = (secret, body) =>
  crypto.createHmac("sha256", secret).update(body).digest("hex");

export function signDeskSession(site, secret, now = Date.now()) {
  const body = `${site}.${now + SESSION_DAYS * DAY_MS}`;
  return `${body}.${sign(secret, body)}`;
}

export function verifyDeskSession(token, site, secret, now = Date.now()) {
  const parts = String(token || "").split(".");
  if (parts.length !== 3 || parts[0] !== site) return false;
  const expires = Number(parts[1]);
  if (!Number.isFinite(expires) || expires <= now) return false;
  return safeEqual(parts[2], sign(secret, `${parts[0]}.${parts[1]}`));
}

export function readCookie(req, name) {
  for (const part of String(req.headers?.cookie || "").split(";")) {
    const i = part.indexOf("=");
    if (i > 0 && part.slice(0, i).trim() === name)
      return decodeURIComponent(part.slice(i + 1).trim());
  }
  return "";
}

export function findDeskPages(rootDir, site) {
  const pages = new Set();
  const dir = path.join(rootDir, site);
  for (const file of fs.existsSync(dir) ? fs.readdirSync(dir) : []) {
    if (!file.endsWith(".html")) continue;
    const html = fs.readFileSync(path.join(dir, file), "utf8");
    if (/<html[^>]*data-coach-page="true"/i.test(html))
      pages.add(file.slice(0, -5).toLowerCase());
  }
  return pages;
}

// "page" = Desk page, "data" = Desk data file, "planner" = coach planner.
export function classifyDeskPath(pathName, query, site, pages) {
  const prefix = `/${site}/`;
  const p = path.posix.normalize(String(pathName || "")).toLowerCase();
  if (!p.startsWith(prefix)) return "";
  const rest = p.slice(prefix.length);
  if (rest.startsWith("data/desk/")) return "data";
  const slug = rest.replace(/\/+$/, "").replace(/\.html$/, "");
  if (slug === "planner" && String(query?.view || "") === "coach")
    return "planner";
  return pages.has(slug) ? "page" : "";
}

export function createDeskLock({
  loadTenants,
  rootDir,
  env = process.env,
  loginLimit = 10,
}) {
  const secret =
    String(env.DESK_SESSION_SECRET || "").trim() ||
    crypto.randomBytes(32).toString("hex");
  const pageCache = new Map();
  const lockedSite = (site) =>
    loadTenants().find(
      (t) =>
        t?.deskLock === true &&
        String(t.tenant_id || "") === site &&
        /^[a-z0-9-]+$/.test(site),
    );
  const pagesFor = (site) => {
    if (!pageCache.has(site)) pageCache.set(site, findDeskPages(rootDir, site));
    return pageCache.get(site);
  };
  const hasSession = (req, site) =>
    verifyDeskSession(readCookie(req, sessionCookieName(site)), site, secret);
  const sameOrigin = (req) => {
    const origin = String(req.headers.origin || "");
    if (!origin) return true;
    try {
      return new URL(origin).host === req.headers.host;
    } catch {
      return false;
    }
  };
  const cookies = (req, site, token, maxAge) => {
    const secure = req.secure ? "; Secure" : "";
    return [
      `${sessionCookieName(site)}=${token}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${maxAge}${secure}`,
      `${hintCookieName(site)}=${token ? "1" : ""}; Path=/${site}/; SameSite=Lax; Max-Age=${maxAge}${secure}`,
    ];
  };

  return {
    isLocked: (site) => Boolean(lockedSite(String(site || ""))),
    hasSession,
    // Tenant ids this browser is signed in to (used by requireDeskAccess).
    sessionTenants(req) {
      return loadTenants()
        .filter((t) => t?.deskLock === true)
        .map((t) => String(t.tenant_id || ""))
        .filter((site) => hasSession(req, site));
    },
    register(app) {
      const loginLimiter = rateLimit({
        windowMs: 15 * 60 * 1000,
        limit: loginLimit,
        standardHeaders: "draft-7",
        legacyHeaders: false,
        skip: (req) =>
          !lockedSite(String(req.params.site || "")) || !sameOrigin(req),
        keyGenerator: (req) =>
          `${String(req.params.site || "")}:${ipKeyGenerator(req.ip || "0.0.0.0")}`,
        handler: (req, res) =>
          res
            .set("Cache-Control", "no-store, private")
            .status(429)
            .json({ error: "Too many attempts — try again in 15 minutes." }),
      });
      app.post("/:site/desk/login", loginLimiter, (req, res, next) => {
        const site = String(req.params.site || "");
        if (!lockedSite(site)) return next();
        res.setHeader("Cache-Control", "no-store, private");
        if (!sameOrigin(req))
          return res.status(403).json({ error: "Forbidden" });
        const password = String(req.body?.password || "");
        const stored = String(env[passwordEnvName(site)] || "").trim();
        if (!password || !stored || !verifyDeskPassword(password, stored))
          return res.status(401).json({ error: "That password didn't work." });
        res.setHeader(
          "Set-Cookie",
          cookies(
            req,
            site,
            signDeskSession(site, secret),
            (SESSION_DAYS * DAY_MS) / 1000,
          ),
        );
        return res.json({ ok: true });
      });
      app.post("/:site/desk/logout", (req, res, next) => {
        const site = String(req.params.site || "");
        if (!lockedSite(site)) return next();
        if (!sameOrigin(req))
          return res.status(403).json({ error: "Forbidden" });
        res.setHeader("Cache-Control", "no-store, private");
        res.setHeader("Set-Cookie", cookies(req, site, "", 0));
        return res.json({ ok: true });
      });
    },
    gate() {
      return (req, res, next) => {
        if (req.method !== "GET" && req.method !== "HEAD") return next();
        let pathName = req.path;
        try {
          pathName = decodeURIComponent(req.path);
        } catch {
          return next();
        }
        const requested = pathName.split("/")[1]?.toLowerCase() || "";
        const tenant = requested && lockedSite(requested);
        if (!tenant) return next();
        const site = String(tenant.tenant_id);
        const kind = classifyDeskPath(
          pathName,
          req.query,
          site,
          pagesFor(site),
        );
        if (!kind) return next();
        res.setHeader("Cache-Control", "no-store, private");
        if (hasSession(req, site)) {
          res.setHeader("X-Robots-Tag", "noindex, nofollow");
          return next();
        }
        if (kind === "data")
          return res.status(404).json({ error: "Not found" });
        if (kind === "planner") {
          const params = new URLSearchParams(
            new URL(req.originalUrl, "http://local").search,
          );
          params.set("view", "client");
          return res.redirect(302, `/${site}/planner.html?${params}`);
        }
        return res.redirect(302, `/${site}/`);
      };
    },
  };
}
