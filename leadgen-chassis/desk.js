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
  const keyInput = root.querySelector("#lg-desk-key");
  const unlockBtn = root.querySelector("[data-desk-unlock]");
  const authMsg = root.querySelector("[data-desk-auth-msg]");
  const statusFilter = root.querySelector("[data-filter-status]");
  const areaFilter = root.querySelector("[data-filter-area]");
  const refreshBtn = root.querySelector("[data-desk-refresh]");
  const leadsEl = root.querySelector("[data-desk-leads]");
  const partnersEl = root.querySelector("[data-desk-partners]");
  const partnerForm = root.querySelector("[data-partner-form]");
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
      <div class="lg-lead-card">
        <div class="lg-lead-head">
          <strong>${esc(p.company_name)}</strong>
          <span class="lg-badge">£${esc(p.price_gbp)} / ${esc(p.billing_model)}</span>
        </div>
        <div class="lg-small lg-muted">${esc(p.contact_name || "—")} · ${esc(p.email)} · ${esc(p.phone || "—")}</div>
        <div class="lg-small">Areas: ${esc((p.locations || []).join(", ") || "All")}</div>
      </div>`,
      )
      .join("");
  }

  function renderLeads(leads) {
    if (!leadsEl) return;
    if (!leads.length) {
      leadsEl.innerHTML =
        '<p class="lg-muted">No enquiries match this filter yet.</p>';
      return;
    }

    const partnerOpts = cachedPartners
      .map(
        (p) =>
          `<option value="${esc(p.id)}">${esc(p.company_name)} (${esc((p.locations || []).join(", ") || "all")})</option>`,
      )
      .join("");

    leadsEl.innerHTML = leads
      .map((l) => {
        const spec = l.calculator_payload || {};
        return `
        <div class="lg-lead-card" data-lead-id="${esc(l.id)}">
          <div class="lg-lead-head">
            <div>
              <strong>${esc(l.company_name || l.contact_name)}</strong>
              <span class="lg-small lg-muted"> · ${esc(l.postcode)} (${esc(l.location_slug)})</span>
            </div>
            <div>
              <span class="lg-badge">Score ${esc(l.lead_score)}/100</span>
              <span class="lg-badge">${esc(l.status)}</span>
            </div>
          </div>
          <div class="lg-small">
            <strong>${esc(l.contact_name)}</strong> · ${esc(l.email)} · ${esc(l.phone)} · Start: ${esc(l.timeframe)}
          </div>
          <div class="lg-small lg-muted">
            Ballpark: £${esc(l.estimate_low)}–£${esc(l.estimate_high)}/mo · ${esc(spec.sqFt || "?")} sq ft · ${esc(spec.visitsPerWeek || "?")}×/wk · ${esc(spec.washrooms ?? "?")} washrooms
          </div>
          ${l.notes ? `<div class="lg-small">Notes: ${esc(l.notes)}</div>` : ""}
          <div class="lg-lead-actions">
            <select data-forward-partner>
              <option value="">Select partner to forward…</option>
              ${partnerOpts}
            </select>
            <button type="button" class="lg-btn lg-btn-primary lg-btn-sm" data-action="forward">Forward lead</button>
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

  unlockBtn?.addEventListener("click", async () => {
    apiKey = String(keyInput?.value || "").trim();
    if (apiKey) sessionStorage.setItem(`lg_desk_key_${cfg.tenantId}`, apiKey);
    const ok = await loadAll();
    if (!ok && authMsg) {
      authMsg.textContent = "Key was not accepted.";
      authMsg.classList.add("is-error");
    }
  });

  refreshBtn?.addEventListener("click", loadAll);
  statusFilter?.addEventListener("change", loadAll);
  areaFilter?.addEventListener("change", loadAll);

  leadsEl?.addEventListener("click", async (e) => {
    const btn = e.target.closest("[data-action]");
    if (!btn) return;
    const card = btn.closest("[data-lead-id]");
    const id = card?.getAttribute("data-lead-id");
    if (!id) return;

    const action = btn.getAttribute("data-action");
    if (action === "forward") {
      const partnerId = card.querySelector("[data-forward-partner]")?.value;
      if (!partnerId) return;
      btn.disabled = true;
      await apiFetch(
        `/api/leadgen/desk/leads/${encodeURIComponent(id)}/forward`,
        {
          method: "POST",
          body: JSON.stringify({ partner_id: partnerId }),
        },
      );
      await loadAll();
    } else if (action === "save-status") {
      const status = card.querySelector("[data-status-select]")?.value;
      btn.disabled = true;
      await apiFetch(`/api/leadgen/desk/leads/${encodeURIComponent(id)}`, {
        method: "PATCH",
        body: JSON.stringify({ status }),
      });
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
    const res = await apiFetch("/api/leadgen/desk/partners", {
      method: "POST",
      body: JSON.stringify({
        company_name: fd.get("company_name"),
        contact_name: fd.get("contact_name"),
        email: fd.get("email"),
        phone: fd.get("phone"),
        locations,
        billing_model: fd.get("billing_model"),
        price_gbp: Number(fd.get("price_gbp") || 75),
        notes: fd.get("notes"),
      }),
    });
    if (res.ok && res.data?.ok) {
      partnerForm.reset();
      if (partnerStatus) {
        partnerStatus.textContent = "Partner saved.";
        partnerStatus.className = "lg-form-status is-ok";
      }
      await loadAll();
    } else if (partnerStatus) {
      partnerStatus.textContent = res.data?.error || "Could not save partner.";
      partnerStatus.className = "lg-form-status is-error";
    }
  });

  // Try loading immediately (works if already signed in via Desk cookie or stored key)
  loadAll();
})();
