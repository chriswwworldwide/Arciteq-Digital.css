// server/desk-strip.js
// Strips the static hidden Desk toolbar (<aside ... data-coach-view>...</aside>)
// from public HTML responses of Desk-locked sites when the visitor is signed out.
// Signed-in coaches (verified via server/desk-lock.js) still receive the intact
// toolbar so coach-view.js works unchanged.

import fs from "node:fs";
import path from "node:path";
import { hintCookieName, readCookie } from "./desk-lock.js";

const DESK_TOOLBAR_RE =
  /<aside\b[^>]*\bdata-coach-view\b[^>]*>[\s\S]*?<\/aside>\s*/gi;

export function stripDeskToolbarMarkup(html) {
  return String(html || "").replace(DESK_TOOLBAR_RE, "");
}

function resolvePublicHtmlFile(rootDir, site, pathName) {
  const prefix = `/${site}`;
  if (pathName === `${prefix}/`) {
    const file = path.join(rootDir, site, "index.html");
    return fs.existsSync(file) ? file : null;
  }
  if (!pathName.startsWith(`${prefix}/`)) return null;
  const rest = pathName.slice(prefix.length + 1);
  // Match "<slug>/" or "<slug>.html" at the tenant root (never nested dirs)
  const m = rest.match(/^([a-z0-9-]+)(?:\/|\.html)$/i);
  if (!m) return null;
  const slug = m[1].toLowerCase();
  const file = path.join(rootDir, site, `${slug}.html`);
  return fs.existsSync(file) ? file : null;
}

export function createDeskStripMiddleware({ deskLock, rootDir }) {
  return (req, res, next) => {
    if (req.method !== "GET" && req.method !== "HEAD") return next();
    let pathName = req.path;
    try {
      pathName = decodeURIComponent(req.path);
    } catch {
      return next();
    }
    const site = pathName.split("/")[1]?.toLowerCase() || "";
    if (!site || !deskLock.isLocked(site)) return next();

    if (pathName === `/${site}`) {
      const qs = req.originalUrl.includes("?")
        ? req.originalUrl.slice(req.originalUrl.indexOf("?"))
        : "";
      return res.redirect(301, `/${site}/${qs}`);
    }

    const file = resolvePublicHtmlFile(rootDir, site, pathName);
    if (!file) return next();

    res.vary("Cookie");
    if (deskLock.hasSession(req, site)) {
      res.setHeader("Cache-Control", "no-store, private");
      return next();
    }

    // Clear any stale readable hint cookie so coach-view.js always shows sign-in
    const hint = hintCookieName(site);
    if (readCookie(req, hint)) {
      const secure = req.secure ? "; Secure" : "";
      res.setHeader(
        "Set-Cookie",
        `${hint}=; Path=/${site}/; SameSite=Lax; Max-Age=0${secure}`,
      );
    }

    const html = fs.readFileSync(file, "utf8");
    const stripped = stripDeskToolbarMarkup(html);
    res.type("html");
    if (req.method === "HEAD") return res.status(200).end();
    return res.status(200).send(stripped);
  };
}
