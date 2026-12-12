// leadgen-chassis/app.js
// Progressive enhancement for vertical: "leadgen" hubs:
// 1) Mobile nav toggle
// 2) Instant zero-reload commercial cost calculator (strict B2B filter)
// 3) Multi-step GDPR-compliant quote form posting to /api/leadgen/enquiry

(function initLeadgenApp() {
  const navBtn = document.querySelector("[data-nav-toggle]");
  const nav = document.getElementById("lg-main-nav");
  if (navBtn && nav) {
    navBtn.addEventListener("click", () => {
      const open = nav.classList.toggle("is-open");
      navBtn.setAttribute("aria-expanded", String(open));
    });
  }

  const ADDONS = {
    consumables: { low: 45, high: 95 },
    "deep-clean": { low: 85, high: 160 },
    windows: { low: 55, high: 120 },
    "carpet-care": { low: 60, high: 130 },
    "key-holding": { low: 30, high: 65 },
  };

  const PREMISES = {
    office: 1.0,
    coworking: 1.08,
    clinic: 1.18,
    "warehouse-office": 1.05,
    showroom: 1.06,
  };

  const fmt = (n) => `£${Number(n || 0).toLocaleString("en-GB")}`;

  document.querySelectorAll("[data-lg-calc]").forEach((shell) => {
    let cfg = {};
    try {
      cfg = JSON.parse(shell.getAttribute("data-lg-calc") || "{}");
    } catch {
      cfg = {};
    }

    const premisesEl = shell.querySelector("#lg-premises");
    const areaEl = shell.querySelector("#lg-area");
    const sizeModeEl = shell.querySelector("#lg-size-mode");
    const sqFtPanel = shell.querySelector('[data-size-panel="sqft"]');
    const desksPanel = shell.querySelector('[data-size-panel="desks"]');
    const sqFtEl = shell.querySelector("#lg-sqft");
    const desksEl = shell.querySelector("#lg-desks");
    const visitsEl = shell.querySelector("#lg-visits");
    const washroomsEl = shell.querySelector("#lg-washrooms");
    const kitchensEl = shell.querySelector("#lg-kitchens");
    const oohEl = shell.querySelector("#lg-ooh");

    const liveBox = shell.querySelector("[data-lg-result]");
    const blockedBox = shell.querySelector("[data-lg-blocked]");
    const monthlyEl = shell.querySelector("[data-lg-monthly]");
    const annualEl = shell.querySelector("[data-lg-annual]");
    const hoursEl = shell.querySelector("[data-lg-hours]");
    const hourlyEl = shell.querySelector("[data-lg-hourly]");

    const form = shell.querySelector("[data-lg-form]");
    const statusEl = shell.querySelector("[data-lg-status]");
    const submitBtn = shell.querySelector("[data-lg-submit]");

    function readInputs() {
      const selectedOpt = areaEl?.selectedOptions?.[0];
      const hourlyLow =
        Number(selectedOpt?.dataset?.low) || Number(cfg.hourlyLow) || 20;
      const hourlyHigh =
        Number(selectedOpt?.dataset?.high) || Number(cfg.hourlyHigh) || 26;
      const sizeMode = sizeModeEl?.value || "sqft";
      const desks = Math.max(4, Math.min(1500, Number(desksEl?.value) || 25));
      const sqFt =
        sizeMode === "desks"
          ? Math.max(400, Math.min(150000, desks * 100))
          : Math.max(400, Math.min(150000, Number(sqFtEl?.value) || 2500));
      const addons = Array.from(
        shell.querySelectorAll('input[name="addons"]:checked'),
      ).map((el) => el.value);

      return {
        premisesType: premisesEl?.value || "office",
        locationSlug: areaEl?.value || cfg.defaultLocationSlug || "south-east",
        sizeMode,
        sqFt,
        desks,
        visitsPerWeek: Math.max(1, Math.min(7, Number(visitsEl?.value) || 5)),
        washrooms: Math.max(0, Math.min(40, Number(washroomsEl?.value) || 0)),
        kitchens: Math.max(0, Math.min(20, Number(kitchensEl?.value) || 0)),
        outOfHours: Boolean(oohEl?.checked),
        addons,
        hourlyLow,
        hourlyHigh,
      };
    }

    function recalc() {
      const v = readInputs();
      if (sqFtPanel && desksPanel) {
        sqFtPanel.hidden = v.sizeMode !== "sqft";
        desksPanel.hidden = v.sizeMode !== "desks";
      }

      if (v.premisesType === "domestic") {
        if (liveBox) liveBox.hidden = true;
        if (form) form.hidden = true;
        if (blockedBox) blockedBox.hidden = false;
        return;
      }

      if (liveBox) liveBox.hidden = false;
      if (form) form.hidden = false;
      if (blockedBox) blockedBox.hidden = true;

      const baseHours = v.sqFt / 1450 + v.washrooms * 0.2 + v.kitchens * 0.17;
      const minHours = Math.max(1.5, Math.round(baseHours * 2) / 2);
      const hoursLow = Math.max(1.5, +(minHours * 0.9).toFixed(1));
      const hoursHigh = Math.max(2.0, +(minHours * 1.15).toFixed(1));
      const pFactor = PREMISES[v.premisesType] || 1.0;
      const oohFactor = v.outOfHours ? 1.07 : 1.0;
      const scaleFactor = v.sqFt >= 10000 ? 0.92 : v.sqFt >= 5000 ? 0.96 : 1.0;
      const monthlyVisits = (v.visitsPerWeek * 52) / 12;

      let addonsLow = 0;
      let addonsHigh = 0;
      for (const key of v.addons) {
        if (ADDONS[key]) {
          addonsLow += ADDONS[key].low;
          addonsHigh += ADDONS[key].high;
        }
      }

      const rawLow =
        hoursLow *
          monthlyVisits *
          v.hourlyLow *
          pFactor *
          oohFactor *
          scaleFactor +
        addonsLow;
      const rawHigh =
        hoursHigh *
          monthlyVisits *
          v.hourlyHigh *
          pFactor *
          oohFactor *
          scaleFactor +
        addonsHigh;

      const monthlyLow = Math.max(240, Math.round(rawLow / 10) * 10);
      const monthlyHigh = Math.max(
        monthlyLow + 80,
        Math.round(rawHigh / 10) * 10,
      );

      if (monthlyEl) {
        monthlyEl.innerHTML = `${fmt(monthlyLow)} – ${fmt(monthlyHigh)}<span>/month + VAT</span>`;
      }
      if (annualEl) {
        annualEl.textContent = `${fmt(monthlyLow * 12)} – ${fmt(monthlyHigh * 12)}`;
      }
      if (hoursEl) {
        hoursEl.textContent = `${hoursLow} – ${hoursHigh} hrs`;
      }
      if (hourlyEl) {
        hourlyEl.textContent = `£${v.hourlyLow} – £${v.hourlyHigh}/hr`;
      }
    }

    shell.addEventListener("input", recalc);
    shell.addEventListener("change", recalc);
    recalc();

    if (!form) return;

    function setStatus(msg, kind) {
      if (!statusEl) return;
      statusEl.textContent = msg || "";
      statusEl.classList.remove("is-error", "is-ok");
      if (kind) statusEl.classList.add(kind);
    }

    function showStep(stepNum) {
      form.querySelectorAll("[data-step]").forEach((el) => {
        el.hidden = el.getAttribute("data-step") !== String(stepNum);
      });
      form.querySelectorAll("[data-step-dot]").forEach((dot) => {
        dot.classList.toggle(
          "is-active",
          dot.getAttribute("data-step-dot") === String(stepNum),
        );
      });
      setStatus("", "");
    }

    const UK_POSTCODE_RE = /^[A-Z]{1,2}\d[A-Z\d]?\s*\d[A-Z]{2}$/i;
    const UK_OUTWARD_RE = /^[A-Z]{1,2}\d[A-Z\d]?$/i;

    form.querySelectorAll("[data-next-step]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const next = btn.getAttribute("data-next-step");
        if (next === "2") {
          const compact = String(
            form.querySelector('input[name="postcode"]')?.value || "",
          )
            .toUpperCase()
            .replace(/[^A-Z0-9]/g, "");
          const pc =
            compact.length > 3
              ? `${compact.slice(0, -3)} ${compact.slice(-3)}`
              : compact;
          if (!UK_POSTCODE_RE.test(pc) && !UK_OUTWARD_RE.test(pc)) {
            setStatus(
              "Please enter a valid UK office postcode (e.g. RG1 3EU).",
              "is-error",
            );
            return;
          }
        }
        showStep(next);
      });
    });

    form.querySelectorAll("[data-prev-step]").forEach((btn) => {
      btn.addEventListener("click", () => {
        showStep(btn.getAttribute("data-prev-step"));
      });
    });

    form.addEventListener("submit", async (e) => {
      e.preventDefault();
      setStatus("Submitting your commercial enquiry…", "");
      if (submitBtn) submitBtn.disabled = true;

      const calc = readInputs();
      const fd = new FormData(form);
      const payload = {
        tenant_id: cfg.tenantId,
        locationSlug: calc.locationSlug,
        premisesType: calc.premisesType,
        postcode: String(fd.get("postcode") || "").trim(),
        timeframe: String(fd.get("timeframe") || "within-30-days"),
        notes: String(fd.get("notes") || "").trim(),
        companyName: String(fd.get("companyName") || "").trim(),
        contactName: String(fd.get("contactName") || "").trim(),
        email: String(fd.get("email") || "").trim(),
        phone: String(fd.get("phone") || "").trim(),
        website_url: String(fd.get("website_url") || ""),
        gdprConsent: Boolean(fd.get("gdprConsent")),
        consentText: cfg.consentText,
        sourcePath: window.location.pathname,
        calculator: {
          premisesType: calc.premisesType,
          sizeMode: calc.sizeMode,
          sqFt: calc.sqFt,
          desks: calc.desks,
          visitsPerWeek: calc.visitsPerWeek,
          washrooms: calc.washrooms,
          kitchens: calc.kitchens,
          outOfHours: calc.outOfHours,
          addons: calc.addons,
        },
      };

      try {
        const res = await fetch(cfg.apiEndpoint || "/api/leadgen/enquiry", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok || !data.ok) {
          setStatus(
            data.error || "Please check your details and try again.",
            "is-error",
          );
          if (submitBtn) submitBtn.disabled = false;
          return;
        }
        form.reset();
        showStep("1");
        setStatus(
          "Thank you — your commercial enquiry is logged. Up to 3 vetted local specialists covering your postcode will be matched shortly.",
          "is-ok",
        );
      } catch {
        setStatus(
          "Network error sending your enquiry. Please try again in a moment.",
          "is-error",
        );
      } finally {
        if (submitBtn) submitBtn.disabled = false;
      }
    });
  });
})();
