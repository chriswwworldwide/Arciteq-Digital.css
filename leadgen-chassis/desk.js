// leadgen-chassis/desk.js
// Protected Lead Desk workspace for vertical: "leadgen" hubs.

(function initLeadgenDesk() {
  const root = document.querySelector("[data-lg-desk]");
  if (!root) return;

  let cfg = {};
  try {
    cfg = JSON.parse(root.getAttribute("data-lg-desk") || "{}");
  } catch {
    cfg = {};
  }

  const authBox = root.querySelector("[data-desk-auth]");
  const appBox = root.querySelector("[data-desk-app]");
  const passwordInput = root.querySelector("#lg-desk-password");
  const passwordBtn = root.querySelector("[data-desk-password-login]");
  const keyInput = root.querySelector("#lg-desk-key");
  const unlockBtn = root.querySelector("[data-desk-unlock]");
  const authMsg = root.querySelector("[data-desk-auth-msg]");
  const statusFilter = root.querySelector("[data-filter-status]");
  const areaFilter = root.querySelector("[data-filter-area]");
  const refreshBtn = root.querySelector("[data-desk-refresh]");
  const indexNowBtn = root.querySelector("[data-desk-indexnow]");
  const indexNowStatus = root.querySelector("[data-desk-indexnow-status]");
  const testDigestBtn = root.querySelector("[data-desk-test-digest]");
  const digestStatus = root.querySelector("[data-desk-digest-status]");
  const leadsEl = root.querySelector("[data-desk-leads]");
  const partnersEl = root.querySelector("[data-desk-partners]");
  const partnerForm = root.querySelector("[data-partner-form]");
  const partnerFormTitle = root.querySelector("[data-partner-form-title]");
  const partnerCancelBtn = root.querySelector("[data-partner-cancel]");
  const partnerStatus = root.querySelector("[data-partner-status]");

  let apiKey = sessionStorage.getItem(`lg_desk_key_${cfg.tenantId}`) || "";
  let cachedPartners = [];

  function headers() {
    const h = { "Content-Type": "application/json" };
    if (apiKey) h["x-admin-key"] = apiKey;
    return h;
  }

  function esc(v) {
    return String(v ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  async function apiFetch(url, opts = {}) {
    const sep = url.includes("?") ? "&" : "?";
    const fullUrl = `${url}${sep}tenant=${encodeURIComponent(cfg.tenantId)}`;
    const res = await fetch(fullUrl, {
      ...opts,
      headers: { ...headers(), ...(opts.headers || {}) },
    });
    const data = await res.json().catch(() => ({}));
    return { ok: res.ok, status: res.status, data };
  }

  function resetPartnerForm() {
    if (!partnerForm) return;
    partnerForm.reset();
    const idField = partnerForm.querySelector('input[name="id"]');
    if (idField) idField.value = "";
    if (partnerFormTitle) partnerFormTitle.textContent = "Add / Update Partner";
    if (partnerCancelBtn) partnerCancelBtn.hidden = true;
  }

  function populatePartnerForm(partner) {
    if (!partnerForm || !partner) return;
    const setVal = (name, val) => {
      const el = partnerForm.querySelector(`[name="${name}"]`);
      if (el) el.value = val ?? "";
    };
    setVal("id", partner.id || "");
    setVal("company_name", partner.company_name || "");
    setVal("contact_name", partner.contact_name || "");
    setVal("email", partner.email || "");
    setVal("phone", partner.phone || "");
    setVal("locations", (partner.locations || []).join(", "));
    setVal("billing_model", partner.billing_model || "per_lead");
    setVal("price_gbp", partner.price_gbp ?? 75);
    setVal("notes", partner.notes || "");
    if (partnerFormTitle) {
      partnerFormTitle.textContent = `Edit Partner: ${partner.company_name}`;
    }
    if (partnerCancelBtn) partnerCancelBtn.hidden = false;
  }

  function renderPartners(partners) {
    cachedPartners = partners || [];
    if (!partnersEl) return;
    if (!cachedPartners.length) {
      partnersEl.innerHTML =
        '<p class="lg-muted">No local partners added yet. Add a commercial cleaning partner on the right.</p>';
      return;
    }
    partnersEl.innerHTML = cachedPartners
      .map(
        (p) => `
      <div class="lg-lead-card" data-partner-id="${esc(p.id)}">
        <div class="lg-lead-head">
          <strong>${esc(p.company_name)}</strong>
          <div>
            <span class="lg-badge">£${esc(p.price_gbp)} / ${esc(p.billing_model)}</span>
            <button type="button" class="lg-btn lg-btn-ghost lg-btn-sm" data-edit-partner="${esc(p.id)}">Edit</button>
          </div>
        </div>
        <div class="lg-small lg-muted">${esc(p.contact_name || "—")} · ${esc(p.email)} · ${esc(p.phone || "—")}</div>
        <div class="lg-small">Areas: ${esc((p.locations || []).join(", ") || "All")}</div>
      </div>`,
      )
      .join("");
  }

  function partnerCoversLead(partner, locationSlug) {
    if (partner.active === false) return false;
    const locs = Array.isArray(partner.locations)
      ? partner.locations
          .map((s) =>
            String(s || "")
              .trim()
              .toLowerCase(),
          )
          .filter(Boolean)
      : [];
    if (!locs.length) return true;
    const loc = String(locationSlug || "")
      .trim()
      .toLowerCase();
    const regionSlugs = Array.isArray(cfg.regions)
      ? cfg.regions.map((r) => String(r || "").toLowerCase())
      : [];
    const isBroadRegion =
      !loc ||
      loc === "uk" ||
      (regionSlugs.length ? regionSlugs.includes(loc) : loc === "south-east");
    if (isBroadRegion) return true;
    return locs.includes(loc);
  }

  function renderAttributionBadge(spec, sourcePath) {
    const attr = spec?.attribution;
    if (attr && typeof attr === "object") {
      const isBing = Boolean(attr.msclkid || attr.utm_source === "bing");
      const isGoogle = Boolean(attr.gclid || attr.utm_source === "google");
      const isPaid = Boolean(
        isBing || isGoogle || attr.utm_medium === "cpc" || attr.utm_source,
      );
      if (isPaid) {
        const channel = isBing
          ? "Bing Ads"
          : isGoogle
            ? "Google Ads"
            : attr.utm_medium
              ? `${attr.utm_source} / ${attr.utm_medium}`
              : attr.utm_source;
        const details = [];
        if (attr.utm_campaign) details.push(attr.utm_campaign);
        if (attr.utm_term) details.push(`"${attr.utm_term}"`);
        const label = details.length
          ? `${channel} · ${details.join(" · ")}`
          : channel;
        return `<span class="lg-badge lg-badge-paid">${esc(label)}</span>`;
      }
      const landing = attr.landing_path || sourcePath || "/";
      return `<span class="lg-badge lg-badge-organic">Organic · ${esc(landing)}</span>`;
    }
    return `<span class="lg-badge lg-badge-organic">Organic · ${esc(sourcePath || "/")}</span>`;
  }

  function renderLeads(leads) {
    if (!leadsEl) return;
    if (!leads.length) {
      leadsEl.innerHTML =
        '<p class="lg-muted">No enquiries match this filter yet.</p>';
      return;
    }

    leadsEl.innerHTML = leads
      .map((l) => {
        const spec = l.calculator_payload || {};
        const attrBadge = renderAttributionBadge(spec, l.source_path);
        const prefLabel =
          spec.preferredContact === "email-first"
            ? "Email first"
            : "Phone or email";
        const scopeSummary =
          spec.sqFt || spec.visitsPerWeek
            ? `Ballpark: £${esc(l.estimate_low)}–£${esc(l.estimate_high)}/mo · ${esc(spec.sqFt || "?")} sq ft${spec.desks ? ` (${esc(spec.desks)} desks)` : ""} · ${esc(spec.visitsPerWeek || "?")}×/wk · ${esc(spec.washrooms ?? "?")} washrooms · ${spec.outOfHours ? "Out-of-hours" : "Business hours"}`
            : `Ballpark: £${esc(l.estimate_low)}–£${esc(l.estimate_high)} guide`;
        const forwarded =
          Array.isArray(l.forwarded_partners) && l.forwarded_partners.length > 0
            ? l.forwarded_partners
            : l.partner_id
              ? [
                  {
                    partner_id: l.partner_id,
                    company_name: l.partner_company || l.partner_id,
                  },
                ]
              : [];
        const sentIds = new Set(
          forwarded.map((f) => String(f?.partner_id || "")),
        );
        const atLimit = forwarded.length >= 3;
        const eligiblePartners = cachedPartners.filter(
          (p) =>
            partnerCoversLead(p, l.location_slug) && !sentIds.has(String(p.id)),
        );
        const partnerOpts = eligiblePartners
          .map(
            (p) =>
              `<option value="${esc(p.id)}">${esc(p.company_name)} (${esc((p.locations || []).join(", ") || "all")})</option>`,
          )
          .join("");
        const forwardedSummary = forwarded.length
          ? `<div class="lg-small">Forwarded (${forwarded.length}/3): ${esc(forwarded.map((f) => f.company_name || f.email || f.partner_id).join(", "))}</div>`
          : "";

        return `
        <div class="lg-lead-card" data-lead-id="${esc(l.id)}">
          <div class="lg-lead-head">
            <div>
              <strong>${esc(l.company_name || l.contact_name)}</strong>
              <span class="lg-small lg-muted"> · ${esc(l.postcode)} (${esc(l.location_slug)})</span>
            </div>
            <div class="lg-lead-badges">
              ${attrBadge}
              <span class="lg-badge">Score ${esc(l.lead_score)}/100</span>
              <span class="lg-badge">${esc(l.status)}</span>
            </div>
          </div>
          <div class="lg-small">
            <strong>${esc(l.contact_name)}</strong> · ${esc(l.email)} · ${esc(l.phone)} · Start: ${esc(l.timeframe)} · Pref: ${esc(prefLabel)}${spec.situation ? ` · Situation: ${esc(spec.situation)}` : ""}
          </div>
          <div class="lg-small lg-muted">
            ${scopeSummary}
          </div>
          ${l.notes ? `<div class="lg-small">Notes: ${esc(l.notes)}</div>` : ""}
          ${forwardedSummary}
          <div class="lg-lead-actions">
            <select data-forward-partner${atLimit ? " disabled" : ""}>
              <option value="">${atLimit ? "Consent limit reached (3/3)" : eligiblePartners.length ? "Select eligible partner to forward…" : "No eligible partners for this area"}</option>
              ${partnerOpts}
            </select>
            <button type="button" class="lg-btn lg-btn-primary lg-btn-sm" data-action="forward"${atLimit || !eligiblePartners.length ? " disabled" : ""}>Forward lead</button>
            <select data-status-select>
              ${["new", "sent_to_partner", "billed", "archived"]
                .map(
                  (st) =>
                    `<option value="${st}"${st === l.status ? " selected" : ""}>${st}</option>`,
                )
                .join("")}
            </select>
            <button type="button" class="lg-btn lg-btn-ghost lg-btn-sm" data-action="save-status">Update status</button>
          </div>
          <p class="lg-form-status" data-lead-msg role="status"></p>
        </div>`;
      })
      .join("");
  }

  async function loadAll() {
    const qs = new URLSearchParams();
    if (statusFilter?.value) qs.set("status", statusFilter.value);
    if (areaFilter?.value) qs.set("locationSlug", areaFilter.value);

    const [pRes, lRes] = await Promise.all([
      apiFetch("/api/leadgen/desk/partners"),
      apiFetch(`/api/leadgen/desk/leads?${qs.toString()}`),
    ]);

    if (pRes.status === 401 || lRes.status === 401) {
      if (authBox) authBox.hidden = false;
      if (appBox) appBox.hidden = true;
      return false;
    }

    if (authBox) authBox.hidden = true;
    if (appBox) appBox.hidden = false;
    renderPartners(pRes.data?.partners || []);
    renderLeads(lRes.data?.enquiries || []);
    return true;
  }

  passwordBtn?.addEventListener("click", async () => {
    const password = String(passwordInput?.value || "");
    if (!password) return;
    if (authMsg) {
      authMsg.textContent = "Signing in…";
      authMsg.className = "lg-form-status";
    }
    const res = await fetch(`/${encodeURIComponent(cfg.tenantId)}/desk/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ password }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      if (authMsg) {
        authMsg.textContent = data.error || "Password was not accepted.";
        authMsg.className = "lg-form-status is-error";
      }
      return;
    }
    if (passwordInput) passwordInput.value = "";
    apiKey = "";
    sessionStorage.removeItem(`lg_desk_key_${cfg.tenantId}`);
    const ok = await loadAll();
    if (!ok && authMsg) {
      authMsg.textContent = "Signed in, but could not load Desk data.";
      authMsg.className = "lg-form-status is-error";
    }
  });

  unlockBtn?.addEventListener("click", async () => {
    apiKey = String(keyInput?.value || "").trim();
    if (apiKey) sessionStorage.setItem(`lg_desk_key_${cfg.tenantId}`, apiKey);
    const ok = await loadAll();
    if (!ok) {
      apiKey = "";
      sessionStorage.removeItem(`lg_desk_key_${cfg.tenantId}`);
      if (authMsg) {
        authMsg.textContent = "Key was not accepted.";
        authMsg.className = "lg-form-status is-error";
      }
    }
  });

  refreshBtn?.addEventListener("click", loadAll);
  statusFilter?.addEventListener("change", loadAll);
  areaFilter?.addEventListener("change", loadAll);
  partnerCancelBtn?.addEventListener("click", resetPartnerForm);

  partnersEl?.addEventListener("click", (e) => {
    const btn = e.target.closest("[data-edit-partner]");
    if (!btn) return;
    const id = btn.getAttribute("data-edit-partner");
    const partner = cachedPartners.find((p) => String(p.id) === String(id));
    if (partner) populatePartnerForm(partner);
  });

  leadsEl?.addEventListener("click", async (e) => {
    const btn = e.target.closest("[data-action]");
    if (!btn) return;
    const card = btn.closest("[data-lead-id]");
    const id = card?.getAttribute("data-lead-id");
    if (!id) return;
    const msgEl = card.querySelector("[data-lead-msg]");

    const action = btn.getAttribute("data-action");
    if (action === "forward") {
      const partnerId = card.querySelector("[data-forward-partner]")?.value;
      if (!partnerId) return;
      btn.disabled = true;
      const res = await apiFetch(
        `/api/leadgen/desk/leads/${encodeURIComponent(id)}/forward`,
        {
          method: "POST",
          body: JSON.stringify({ partner_id: partnerId }),
        },
      );
      if (!res.ok) {
        btn.disabled = false;
        if (msgEl) {
          msgEl.textContent = res.data?.error || "Could not forward lead.";
          msgEl.className = "lg-form-status is-error";
        }
        return;
      }
      await loadAll();
    } else if (action === "save-status") {
      const status = card.querySelector("[data-status-select]")?.value;
      btn.disabled = true;
      const res = await apiFetch(
        `/api/leadgen/desk/leads/${encodeURIComponent(id)}`,
        {
          method: "PATCH",
          body: JSON.stringify({ status }),
        },
      );
      if (!res.ok) {
        btn.disabled = false;
        if (msgEl) {
          msgEl.textContent = res.data?.error || "Could not update status.";
          msgEl.className = "lg-form-status is-error";
        }
        return;
      }
      await loadAll();
    }
  });

  partnerForm?.addEventListener("submit", async (e) => {
    e.preventDefault();
    const fd = new FormData(partnerForm);
    const locations = String(fd.get("locations") || "")
      .split(",")
      .map((s) => s.trim().toLowerCase())
      .filter(Boolean);
    const rawPrice = String(fd.get("price_gbp") ?? "").trim();
    const priceGbp = rawPrice === "" ? 75 : Number(rawPrice);
    const partnerId = String(fd.get("id") || "").trim();

    const res = await apiFetch("/api/leadgen/desk/partners", {
      method: "POST",
      body: JSON.stringify({
        id: partnerId || undefined,
        company_name: fd.get("company_name"),
        contact_name: fd.get("contact_name"),
        email: fd.get("email"),
        phone: fd.get("phone"),
        locations,
        billing_model: fd.get("billing_model"),
        price_gbp: Number.isFinite(priceGbp) ? Math.max(0, priceGbp) : 75,
        notes: fd.get("notes"),
      }),
    });
    if (res.ok && res.data?.ok) {
      resetPartnerForm();
      if (partnerStatus) {
        partnerStatus.textContent = partnerId
          ? "Partner updated."
          : "Partner saved.";
        partnerStatus.className = "lg-form-status is-ok";
      }
      await loadAll();
    } else if (partnerStatus) {
      partnerStatus.textContent = res.data?.error || "Could not save partner.";
      partnerStatus.className = "lg-form-status is-error";
    }
  });

  indexNowBtn?.addEventListener("click", async () => {
    indexNowBtn.disabled = true;
    if (indexNowStatus) {
      indexNowStatus.textContent = "Pinging IndexNow…";
    }
    const res = await apiFetch("/api/leadgen/desk/indexnow", {
      method: "POST",
    });
    indexNowBtn.disabled = false;
    if (!indexNowStatus) return;
    if (res.ok && res.data?.ok) {
      indexNowStatus.textContent = res.data.skipped
        ? "IndexNow key not configured."
        : `Pinged IndexNow (${res.data.submittedCount} live URLs, HTTP ${res.data.status}).`;
    } else {
      indexNowStatus.textContent = res.data?.error || "IndexNow ping failed.";
    }
  });

  testDigestBtn?.addEventListener("click", async () => {
    testDigestBtn.disabled = true;
    if (digestStatus) {
      digestStatus.textContent = "Sending weekly test digest…";
    }
    const res = await apiFetch("/api/leadgen/desk/test-digest", {
      method: "POST",
    });
    testDigestBtn.disabled = false;
    if (!digestStatus) return;
    if (res.ok && res.data?.ok) {
      digestStatus.textContent = res.data.sent
        ? `Sent test digest (${res.data.weekKey}, ${res.data.hubCount} hubs).`
        : res.data.reason || "Digest generated (email not configured).";
    } else {
      digestStatus.textContent = res.data?.error || "Test digest failed.";
    }
  });

  // Try loading immediately (works if already signed in via Desk cookie or stored key)
  loadAll();
})();
