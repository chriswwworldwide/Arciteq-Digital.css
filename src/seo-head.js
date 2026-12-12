// src/seo-head.js
// Pure helper to inject page-specific <title>, <meta name="description">,
// and <link id="canonical-link" rel="canonical"> into shared HTML shells
// (product.html, collection.html) on the server so crawlers see accurate
// metadata without executing client JS.

function escapeHtml(value) {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

export function injectPageSeoHead(
  html,
  { title, description, canonicalUrl } = {},
) {
  let out = String(html || "");

  if (title) {
    const safeTitle = escapeHtml(String(title).trim());
    out = out.replace(
      /<title([^>]*)>[\s\S]*?<\/title>/i,
      `<title$1>${safeTitle}</title>`,
    );
  }

  if (description) {
    const safeDesc = escapeHtml(
      String(description).replace(/\s+/g, " ").trim().slice(0, 320),
    );
    out = out.replace(
      /<meta\b[^>]*\bname=["']description["'][^>]*>/i,
      `<meta name="description" content="${safeDesc}" />`,
    );
  }

  if (canonicalUrl) {
    const safeCanonical = escapeHtml(String(canonicalUrl).trim());
    out = out.replace(
      /<link\b[^>]*\brel=["']canonical["'][^>]*>/i,
      `<link id="canonical-link" rel="canonical" href="${safeCanonical}" />`,
    );
  }

  return out;
}

export function titleCaseSlug(slug) {
  return String(slug || "")
    .split("-")
    .filter(Boolean)
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
    .join(" ");
}
