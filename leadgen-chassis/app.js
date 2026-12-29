// leadgen-chassis/app.js
// Progressive enhancement for vertical: "leadgen" hubs:
// 1) Mobile nav toggle
// 2) Instant zero-reload cost calculator dispatched by cfg.calculatorType
// 3) Shared multi-step GDPR-compliant quote form posting to /api/leadgen/enquiry

(function initLeadgenApp() {
  const navBtn = document.querySelector("[data-nav-toggle]");
  const nav = document.getElementById("lg-main-nav");
  if (navBtn && nav) {
    navBtn.addEventListener("click", () => {
      const open = nav.classList.toggle("is-open");
      navBtn.setAttribute("aria-expanded", String(open));
    });
    nav.addEventListener("click", (event) => {
      if (!event.target.closest("a[href]")) return;
      nav.classList.remove("is-open");
      navBtn.setAttribute("aria-expanded", "false");
    });
  }

  // Capture paid/organic attribution on first page load and persist across
  // session navigation (e.g. /areas/reading/ -> /calculator/) so Bing Ads
  // click parameters (utm_term, msclkid, etc.) are never lost.
  const ATTR_STORAGE_KEY = "lg_attribution_v1";
  const ATTR_PARAMS = [
    "utm_source",
    "utm_medium",
    "utm_campaign",
    "utm_term",
    "utm_content",
    "msclkid",
    "gclid",
  ];

  function captureAttribution() {
    let stored = null;
    try {
      const raw = sessionStorage.getItem(ATTR_STORAGE_KEY);
      if (raw) stored = JSON.parse(raw);
    } catch {
      stored = null;
    }

    const qs = new URLSearchParams(window.location.search || "");
    const fresh = {};
    for (const key of ATTR_PARAMS) {
      const val = String(qs.get(key) || "").trim();
      if (val) fresh[key] = val.slice(0, 160);
    }
    const hasFreshPaid = Boolean(
      fresh.utm_source || fresh.msclkid || fresh.gclid,
    );

    let next = stored && typeof stored === "object" ? { ...stored } : {};
    if (hasFreshPaid) {
      next = {
        ...fresh,
        landing_path: window.location.pathname,
      };
      if (document.referrer) {
        next.referrer = String(document.referrer).slice(0, 300);
      }
    } else if (!next.landing_path) {
      next = {
        ...fresh,
        landing_path: window.location.pathname,
      };
      if (document.referrer) {
        next.referrer = String(document.referrer).slice(0, 300);
      }
    }

    try {
      sessionStorage.setItem(ATTR_STORAGE_KEY, JSON.stringify(next));
    } catch {
      // Ignore storage quota/privacy mode errors
    }
    return next;
  }

  function getAttribution() {
    try {
      const raw = sessionStorage.getItem(ATTR_STORAGE_KEY);
      if (raw) return JSON.parse(raw);
    } catch {
      // Fall through
    }
    return captureAttribution();
  }

  captureAttribution();

  const OFFICE_ADDONS = {
    consumables: { low: 45, high: 95 },
    "deep-clean": { low: 85, high: 160 },
    windows: { low: 55, high: 120 },
    "carpet-care": { low: 60, high: 130 },
    "key-holding": { low: 30, high: 65 },
  };

  const OFFICE_PREMISES = {
    office: 1.0,
    coworking: 1.08,
    clinic: 1.18,
    "warehouse-office": 1.05,
    showroom: 1.06,
  };

  const fmt = (n) => `£${Number(n || 0).toLocaleString("en-GB")}`;

  // Pluggable client-side calculator registry keyed by site.calculatorType.
  const CALCULATORS = {
    "solar-battery": {
      load: () => import("./solar-battery.js"),
      readInputs(shell, cfg) {
        const selected = (name) =>
          shell.querySelector(`[name="${name}"]:checked`)?.value;
        const area = shell.querySelector("#lg-area");
        const option = area?.selectedOptions[0];
        return {
          locationSlug: area?.value || cfg.defaultLocationSlug,
          pricing: {
            projectLow: option?.dataset.low ?? cfg.hourlyLow,
            projectHigh: option?.dataset.high ?? cfg.hourlyHigh,
          },
          calculator: {
            systemSizeKw: selected("systemSizeKw"),
            batteryKwh: selected("batteryKwh"),
            roofAspect: shell.querySelector("#lg-roofAspect")?.value,
            propertyType: shell.querySelector("#lg-propertyType")?.value,
            evCharger: shell.querySelector('[name="evCharger"]')?.checked,
          },
        };
      },
      recalc(shell, _cfg, values, solar) {
        const formatted = solar.formatSolarBatteryResult(
          solar.calculateSolarBatteryEstimate(
            values.calculator,
            values.pricing,
          ),
        );
        let estimateChanged = false;
        shell.querySelectorAll("[data-solar-result]").forEach((el) => {
          const text = formatted[el.dataset.solarResult];
          if (el.textContent === text) return;
          el.textContent = text;
          if (el.dataset.solarResult !== "summary") estimateChanged = true;
        });
        if (
          estimateChanged &&
          !window.matchMedia("(prefers-reduced-motion: reduce)").matches
        ) {
          shell.querySelector(".lg-calc-result-card")?.animate(
            {
              backgroundColor: [
                "var(--lg-accent-soft)",
                "var(--lg-solar-result-bg)",
              ],
            },
            { duration: 650, easing: "ease-out" },
          );
        }
      },
    },
    "office-cleaning": {
      readInputs(shell, cfg) {
        const premisesEl = shell.querySelector("#lg-premises");
        const areaEl = shell.querySelector("#lg-area");
        const sizeModeEl = shell.querySelector("#lg-size-mode");
        const sqFtEl = shell.querySelector("#lg-sqft");
        const desksEl = shell.querySelector("#lg-desks");
        const visitsEl = shell.querySelector("#lg-visits");
        const washroomsEl = shell.querySelector("#lg-washrooms");
        const kitchensEl = shell.querySelector("#lg-kitchens");
        const oohEl = shell.querySelector("#lg-ooh");

        const selectedOpt = areaEl?.selectedOptions?.[0];
        const hourlyLow =
          Number(selectedOpt?.dataset?.low) || Number(cfg.hourlyLow) || 20;
        const hourlyHigh =
          Number(selectedOpt?.dataset?.high) || Number(cfg.hourlyHigh) || 26;
        const sizeMode = sizeModeEl?.value || "desks";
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
          locationSlug: areaEl?.value || cfg.defaultLocationSlug || "uk",
          hourlyLow,
          hourlyHigh,
          calculator: {
            premisesType: premisesEl?.value || "office",
            sizeMode,
            sqFt,
            desks,
            visitsPerWeek: Math.max(
              1,
              Math.min(7, Number(visitsEl?.value) || 5),
            ),
            washrooms: Math.max(
              0,
              Math.min(40, Number(washroomsEl?.value) || 0),
            ),
            kitchens: Math.max(0, Math.min(20, Number(kitchensEl?.value) || 0)),
            outOfHours: Boolean(oohEl?.checked),
            addons,
          },
        };
      },

      recalc(shell, cfg, v) {
        const sqFtPanel = shell.querySelector('[data-size-panel="sqft"]');
        const desksPanel = shell.querySelector('[data-size-panel="desks"]');
        const liveBox = shell.querySelector("[data-lg-result]");
        const blockedBox = shell.querySelector("[data-lg-blocked]");
        const form = shell.querySelector("[data-lg-form]");
        const confirmCard = shell.querySelector("[data-lg-confirm]");
        const monthlyEl = shell.querySelector("[data-lg-monthly]");
        const annualEl = shell.querySelector("[data-lg-annual]");
        const hoursEl = shell.querySelector("[data-lg-hours]");
        const hourlyEl = shell.querySelector("[data-lg-hourly]");

        const c = v.calculator;
        if (sqFtPanel && desksPanel) {
          sqFtPanel.hidden = c.sizeMode !== "sqft";
          desksPanel.hidden = c.sizeMode !== "desks";
        }
        shell.querySelectorAll("[data-size-toggle]").forEach((btn) => {
          const active = btn.getAttribute("data-size-toggle") === c.sizeMode;
          btn.classList.toggle("is-active", active);
          btn.setAttribute("aria-pressed", String(active));
        });
        shell.querySelectorAll("[data-desk-preset]").forEach((btn) => {
          const active =
            Number(btn.getAttribute("data-desk-preset")) === c.desks;
          btn.classList.toggle("is-active", active);
          btn.setAttribute("aria-pressed", String(active));
        });

        if (v.premisesType === "domestic") {
          if (liveBox) liveBox.hidden = true;
          if (form) form.hidden = true;
          if (confirmCard) confirmCard.hidden = true;
          if (blockedBox) blockedBox.hidden = false;
          return;
        }

        const confirmVisible = Boolean(confirmCard && !confirmCard.hidden);
        if (liveBox) liveBox.hidden = false;
        if (form) form.hidden = confirmVisible;
        if (blockedBox) blockedBox.hidden = true;

        const baseHours = c.sqFt / 1450 + c.washrooms * 0.2 + c.kitchens * 0.17;
        const minHours = Math.max(1.5, Math.round(baseHours * 2) / 2);
        const hoursLow = Math.max(1.5, +(minHours * 0.9).toFixed(1));
        const hoursHigh = Math.max(2.0, +(minHours * 1.15).toFixed(1));
        const pFactor = OFFICE_PREMISES[v.premisesType] || 1.0;
        const oohFactor = c.outOfHours ? 1.07 : 1.0;
        const scaleFactor =
          c.sqFt >= 10000 ? 0.92 : c.sqFt >= 5000 ? 0.96 : 1.0;
        const monthlyVisits = (c.visitsPerWeek * 52) / 12;

        let addonsLow = 0;
        let addonsHigh = 0;
        for (const key of c.addons) {
          if (OFFICE_ADDONS[key]) {
            addonsLow += OFFICE_ADDONS[key].low;
            addonsHigh += OFFICE_ADDONS[key].high;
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
      },
    },

    "project-estimate": {
      readInputs(shell, cfg) {
        const areaEl = shell.querySelector("#lg-area");
        const scopeEl = shell.querySelector("#lg-project-scope");
        const sizeEl = shell.querySelector("#lg-property-size");
        const selectedOpt = areaEl?.selectedOptions?.[0];
        const baseLow =
          Number(selectedOpt?.dataset?.low) || Number(cfg.projectLow) || 4500;
        const baseHigh =
          Number(selectedOpt?.dataset?.high) || Number(cfg.projectHigh) || 9500;
        return {
          premisesType: "residential",
          locationSlug: areaEl?.value || cfg.defaultLocationSlug || "uk",
          baseLow,
          baseHigh,
          calculator: {
            projectScope: scopeEl?.value || "standard",
            propertySize: sizeEl?.value || "medium",
          },
        };
      },

      recalc(shell, cfg, v) {
        const c = v.calculator;
        const sizeMult =
          c.propertySize === "small"
            ? 0.85
            : c.propertySize === "large"
              ? 1.25
              : 1.0;
        const scopeMult =
          c.projectScope === "full-upgrade"
            ? 1.2
            : c.projectScope === "survey-only"
              ? 0.75
              : 1.0;
        const low = Math.max(
          500,
          Math.round((v.baseLow * sizeMult * scopeMult) / 50) * 50,
        );
        const high = Math.max(
          low + 500,
          Math.round((v.baseHigh * sizeMult * scopeMult) / 50) * 50,
        );
        const priceEl = shell.querySelector("[data-lg-project-price]");
        if (priceEl) {
          priceEl.innerHTML = `${fmt(low)} – ${fmt(high)}<span> guide range</span>`;
        }
      },
    },

    "septic-gbr": {
      readInputs(shell, cfg) {
        const areaEl = shell.querySelector("#lg-area");
        const selectedOpt = areaEl?.selectedOptions?.[0];
        const baseLow =
          Number(selectedOpt?.dataset?.low) || Number(cfg.projectLow) || 9500;
        const baseHigh =
          Number(selectedOpt?.dataset?.high) ||
          Number(cfg.projectHigh) ||
          17500;
        const bedrooms = Math.max(
          1,
          Math.min(12, Number(shell.querySelector("#lg-bedrooms")?.value) || 4),
        );
        const dischargeType =
          shell.querySelector("#lg-discharge")?.value || "watercourse";
        const tankAge =
          shell.querySelector("#lg-tank-age")?.value || "pre-2000";
        const groundType =
          shell.querySelector("#lg-ground-type")?.value || "unknown";
        const projectScope =
          shell.querySelector("#lg-septic-scope")?.value || "full-stp-upgrade";

        return {
          premisesType: "residential",
          locationSlug: areaEl?.value || cfg.defaultLocationSlug || "uk",
          baseLow,
          baseHigh,
          calculator: {
            bedrooms,
            dischargeType,
            tankAge,
            groundType,
            projectScope,
          },
        };
      },

      recalc(shell, _cfg, v) {
        const c = v.calculator;
        const recommendedPe = c.bedrooms <= 4 ? 6 : c.bedrooms <= 6 ? 8 : 12;

        shell.querySelectorAll("[data-bedroom-preset]").forEach((btn) => {
          const active =
            Number(btn.getAttribute("data-bedroom-preset")) === c.bedrooms;
          btn.classList.toggle("is-active", active);
          btn.setAttribute("aria-pressed", String(active));
        });

        let statusClass = "is-ok";
        let headline =
          "Likely compliant under England's 2020 General Binding Rules (subject to maintenance)";
        let detail =
          "In England, septic tanks discharging to a compliant BS 6297 drainage field (or sealed cesspools) remain permitted if maintained, structurally sound, and outside Source Protection Zone 1. Properties in Wales (NRW) or Scotland (SEPA) require separate registration or permits.";

        if (
          c.dischargeType === "watercourse" ||
          c.dischargeType === "soakaway-pit"
        ) {
          statusClass = "is-action";
          headline =
            c.dischargeType === "soakaway-pit"
              ? "Soakaway pit non-compliant — upgrade or BS 6297 drainage field required"
              : "Upgrade required in England under Environment Agency General Binding Rules (2020)";
          detail =
            c.dischargeType === "soakaway-pit"
              ? "Deep brick soakaway pits and crate soakaways do not meet BS 6297 or Building Regulations Part H for foul sewage. Replace with a compliant BS 6297 drainage field (in permeable ground) or upgrade to a BS EN 12566-3 sewage treatment plant discharging to a compliant watercourse or BS 6297 drainage field — never into an old soakaway pit."
              : "In England, septic tanks can no longer discharge directly to a ditch, stream, or watercourse — upgrade to a BS EN 12566-3 sewage treatment plant or compliant drainage field. Properties in Wales (NRW) or Scotland (SEPA) follow separate registration/permit rules.";
        } else if (
          c.dischargeType === "unknown" ||
          c.tankAge === "pre-2000" ||
          c.tankAge === "unknown" ||
          (c.dischargeType !== "cesspool" &&
            (c.groundType === "clay" || c.groundType === "unknown"))
        ) {
          statusClass = "is-check";
          headline = "Drainage & compliance survey recommended before quoting";
          detail =
            "Pre-2000 tanks, heavy clay soils, or unverified outlets, tank ages, or ground percolation often fail homebuyer surveys. A site inspection confirms requirements under England's General Binding Rules (or NRW in Wales / SEPA in Scotland).";
        }

        const verdictBox = shell.querySelector("[data-gbr-verdict]");
        const verdictTitle = shell.querySelector("[data-gbr-title]");
        const verdictBody = shell.querySelector("[data-gbr-body]");
        if (verdictBox) {
          verdictBox.className = `lg-gbr-verdict ${statusClass}`;
        }
        if (verdictTitle) verdictTitle.textContent = headline;
        if (verdictBody) verdictBody.textContent = detail;

        let low;
        let high;
        if (c.projectScope === "survey-inspection") {
          low = 350;
          high = c.bedrooms >= 6 ? 750 : 650;
        } else if (c.projectScope === "drainage-field") {
          const peFactor =
            recommendedPe >= 12 ? 1.3 : recommendedPe >= 8 ? 1.15 : 1.0;
          const clayFactor = c.groundType === "clay" ? 1.2 : 1.0;
          low = Math.round((4500 * peFactor * clayFactor) / 50) * 50;
          high = Math.round((8500 * peFactor * clayFactor) / 50) * 50;
        } else {
          const peFactor =
            recommendedPe >= 12 ? 1.35 : recommendedPe >= 8 ? 1.16 : 1.0;
          const clayFactor = c.groundType === "clay" ? 1.12 : 1.0;
          const ageFactor = c.tankAge === "pre-2000" ? 1.06 : 1.0;
          const factor = peFactor * clayFactor * ageFactor;
          low = Math.max(5500, Math.round((v.baseLow * factor) / 100) * 100);
          high = Math.max(
            low + 2000,
            Math.round((v.baseHigh * factor) / 100) * 100,
          );
        }

        const priceEl = shell.querySelector("[data-lg-septic-price]");
        const peEl = shell.querySelector("[data-lg-septic-pe]");
        if (priceEl) {
          priceEl.innerHTML = `${fmt(low)} – ${fmt(high)}<span> guide range (installed)</span>`;
        }
        if (peEl) {
          peEl.textContent = `${recommendedPe}-person (PE) BS EN 12566-3 sizing`;
        }
      },
    },
    "conservatory-roof": {
      readInputs(shell, cfg) {
        const areaSelect = shell.querySelector("#lg-area");
        const opt = areaSelect?.selectedOptions?.[0];
        const baseLow = Number(opt?.dataset?.low) || cfg.projectLow || 6200;
        const baseHigh = Number(opt?.dataset?.high) || cfg.projectHigh || 9600;
        const conservatoryStyle =
          shell.querySelector("#lg-roof-style")?.value || "edwardian";
        const sizeInput = shell.querySelector("#lg-roof-size");
        const rawSqm = Number(sizeInput?.value || 12);
        const footprintSqm = Math.max(
          6,
          Math.min(45, Math.round(Number.isFinite(rawSqm) ? rawSqm : 12)),
        );
        if (sizeInput && Number.isFinite(rawSqm) && rawSqm > 45) {
          sizeInput.value = String(footprintSqm);
        }
        const currentRoof =
          shell.querySelector("#lg-current-roof")?.value || "polycarbonate";
        const roofType =
          shell.querySelector("#lg-roof-type")?.value || "tiled-warm";
        const finishSelect = shell.querySelector("#lg-frame-finish");
        const isGlass = roofType === "thermal-glass";
        if (finishSelect) {
          const stdOpt = finishSelect.querySelector(
            'option[value="plastered-standard"]',
          );
          const upgOpt = finishSelect.querySelector(
            'option[value="frame-upgrade"]',
          );
          const shellOpt = finishSelect.querySelector(
            'option[value="shell-only"]',
          );
          if (stdOpt) {
            stdOpt.textContent = isGlass
              ? "Keep existing frames (thermal glass swap)"
              : "Keep existing frames + plastered ceiling & LEDs";
          }
          if (upgOpt) {
            upgOpt.textContent = isGlass
              ? "Reinforce / upgrade frames + thermal glass roof"
              : "Reinforce / upgrade frames + plastered ceiling";
          }
          if (shellOpt) {
            shellOpt.hidden = isGlass;
            shellOpt.disabled = isGlass;
            if (isGlass && finishSelect.value === "shell-only") {
              finishSelect.value = "plastered-standard";
            }
          }
        }
        const rawFinish = finishSelect?.value || "plastered-standard";
        const frameFinish = isGlass
          ? rawFinish === "frame-upgrade"
            ? "frame-upgrade"
            : "glass-swap"
          : rawFinish;
        return {
          locationSlug: areaSelect?.value || cfg.defaultLocationSlug || "",
          baseLow,
          baseHigh,
          calculator: {
            conservatoryStyle,
            footprintSqm,
            currentRoof,
            roofType,
            frameFinish,
          },
        };
      },
      recalc(shell, _cfg, v) {
        const c = v.calculator;
        shell.querySelectorAll("[data-roof-size-preset]").forEach((btn) => {
          const active =
            Number(btn.getAttribute("data-roof-size-preset")) ===
            c.footprintSqm;
          btn.classList.toggle("is-active", active);
          btn.setAttribute("aria-pressed", String(active));
        });
        shell.querySelectorAll("[data-roof-style-btn]").forEach((btn) => {
          const active =
            btn.getAttribute("data-roof-style-btn") === c.conservatoryStyle;
          btn.classList.toggle("is-active", active);
          btn.setAttribute("aria-pressed", String(active));
        });

        const styleFactorMap = {
          "lean-to": 0.94,
          edwardian: 1.0,
          victorian: 1.12,
          gable: 1.15,
          "p-shape": 1.32,
        };
        const roofTypeFactorMap = {
          "tiled-warm": 1.0,
          "tiled-velux": 1.16,
          "hybrid-solid": 1.18,
          "thermal-glass": 0.88,
        };
        const finishFactorMap = {
          "plastered-standard": 1.0,
          "frame-upgrade": 1.22,
          "shell-only": 0.86,
        };

        const styleFactor = styleFactorMap[c.conservatoryStyle] || 1.0;
        const roofFactor = roofTypeFactorMap[c.roofType] || 1.0;
        const finishFactor = finishFactorMap[c.frameFinish] || 1.0;
        const sizeFactor = Math.pow(c.footprintSqm / 12, 0.72);
        const combined = styleFactor * roofFactor * finishFactor * sizeFactor;

        const low = Math.max(
          3800,
          Math.round((v.baseLow * combined) / 100) * 100,
        );
        const high = Math.max(
          low + 1500,
          Math.round((v.baseHigh * combined) / 100) * 100,
        );

        const isSolidOrHybrid = c.roofType !== "thermal-glass";
        const isOver30Sqm = c.footprintSqm > 30;
        const needsRegs = isSolidOrHybrid || isOver30Sqm;
        const needsFrameCheck =
          c.frameFinish === "frame-upgrade" ||
          c.currentRoof === "leaking-damaged";

        const statusClass = needsRegs ? "is-check" : "is-ok";
        const headline = isSolidOrHybrid
          ? "Building Regulations sign-off required in England & Wales (usually handled by installer)"
          : isOver30Sqm
            ? "Building Regulations approval required (over 30 m² floor area in England & Wales)"
            : "Like-for-like thermal glass swap — normally Building Regulations exempt in England & Wales";
        let detail = isSolidOrHybrid
          ? "Switching from polycarbonate or glass to a solid or hybrid warm roof changes structural load and thermal performance, so Building Control sign-off (LABC, Assent, or local council) is required in England & Wales. Reputable installers include this and inspect existing window frames for load capacity on survey. Properties in Scotland require a separate Building Warrant."
          : isOver30Sqm
            ? "Conservatory Building Regulations exemption in England & Wales only applies to ground-level conservatories up to 30 m² floor area. Over 30 m², even a thermal glass roof replacement requires Building Control sign-off (or a Building Warrant in Scotland)."
            : "Replacing polycarbonate or older glazing with modern solar-control thermal glass typically retains conservatory Building Regulations exemption in England & Wales for conservatories up to 30 m² where external-grade doors separate the house and heating is independently controlled. Properties in Scotland follow separate Building Warrant rules.";
        if (needsFrameCheck) {
          detail +=
            " A structural load check of your existing frames and dwarf walls is recommended before ordering.";
        }

        const verdictBox = shell.querySelector("[data-roof-verdict]");
        const verdictTitle = shell.querySelector("[data-roof-title]");
        const verdictBody = shell.querySelector("[data-roof-body]");
        if (verdictBox) {
          verdictBox.className = `lg-gbr-verdict ${statusClass}`;
        }
        if (verdictTitle) verdictTitle.textContent = headline;
        if (verdictBody) verdictBody.textContent = detail;

        const priceEl = shell.querySelector("[data-lg-roof-price]");
        const uValueEl = shell.querySelector("[data-lg-roof-uvalue]");
        const daysEl = shell.querySelector("[data-lg-roof-days]");
        if (priceEl) {
          priceEl.innerHTML = `${fmt(low)} – ${fmt(high)}<span> guide range (installed)</span>`;
        }
        if (uValueEl) {
          uValueEl.textContent = isSolidOrHybrid
            ? "0.15–0.18 W/m²K (warm solid roof)"
            : "1.0–1.2 W/m²K (solar-control thermal glass)";
        }
        if (daysEl) {
          const days =
            c.roofType === "thermal-glass"
              ? "1–2 days"
              : c.conservatoryStyle === "p-shape" ||
                  c.frameFinish === "frame-upgrade"
                ? "5–7 days"
                : "3–5 days";
          daysEl.textContent = isSolidOrHybrid
            ? `${days} (inc. Building Control sign-off)`
            : `${days} (like-for-like glazing swap)`;
        }
      },
    },
  };

  document.querySelectorAll("[data-lg-calc]").forEach(async (shell) => {
    let cfg = {};
    try {
      cfg = JSON.parse(shell.getAttribute("data-lg-calc") || "{}");
    } catch {
      cfg = {};
    }

    const calcImpl =
      CALCULATORS[cfg.calculatorType] || CALCULATORS["project-estimate"];
    const calculatorModule = calcImpl.load ? await calcImpl.load() : undefined;

    const form = shell.querySelector("[data-lg-form]");
    const confirmCard = shell.querySelector("[data-lg-confirm]");
    const statusEl = shell.querySelector("[data-lg-status]");
    const submitBtn = shell.querySelector("[data-lg-submit]");

    function recalc() {
      const v = calcImpl.readInputs(shell, cfg);
      calcImpl.recalc(shell, cfg, v, calculatorModule);
    }

    // Touch-friendly segmented toggle (By desks | By sq ft)
    shell.querySelectorAll("[data-size-toggle]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const mode = btn.getAttribute("data-size-toggle");
        const modeInput = shell.querySelector("#lg-size-mode");
        if (modeInput && mode) {
          modeInput.value = mode;
          recalc();
        }
      });
    });

    // 1-tap quick desk presets (10, 25, 50, 100 desks)
    shell.querySelectorAll("[data-desk-preset]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const preset = Number(btn.getAttribute("data-desk-preset"));
        const desksInput = shell.querySelector("#lg-desks");
        const modeInput = shell.querySelector("#lg-size-mode");
        if (modeInput) modeInput.value = "desks";
        if (desksInput && Number.isFinite(preset)) {
          desksInput.value = String(preset);
          recalc();
        }
      });
    });

    // 1-tap quick bedroom presets (septic-gbr calculator)
    shell.querySelectorAll("[data-bedroom-preset]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const preset = Number(btn.getAttribute("data-bedroom-preset"));
        const bedroomsInput = shell.querySelector("#lg-bedrooms");
        if (bedroomsInput && Number.isFinite(preset)) {
          bedroomsInput.value = String(preset);
          recalc();
        }
      });
    });

    // 1-tap conservatory roof-style SVG picker buttons
    shell.querySelectorAll("[data-roof-style-btn]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const styleVal = btn.getAttribute("data-roof-style-btn");
        const styleSelect = shell.querySelector("#lg-roof-style");
        if (styleSelect && styleVal) {
          styleSelect.value = styleVal;
          recalc();
        }
      });
    });

    // 1-tap quick footprint presets (conservatory-roof calculator)
    shell.querySelectorAll("[data-roof-size-preset]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const preset = Number(btn.getAttribute("data-roof-size-preset"));
        const sizeInput = shell.querySelector("#lg-roof-size");
        if (sizeInput && Number.isFinite(preset)) {
          sizeInput.value = String(preset);
          recalc();
        }
      });
    });

    // Sync clamped conservatory footprint on change/blur so visible value always matches submitted quote
    const roofSizeInput = shell.querySelector("#lg-roof-size");
    if (roofSizeInput) {
      roofSizeInput.addEventListener("change", () => {
        const raw = Number(roofSizeInput.value || 12);
        const clamped = Math.max(
          6,
          Math.min(45, Math.round(Number.isFinite(raw) ? raw : 12)),
        );
        roofSizeInput.value = String(clamped);
        recalc();
      });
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
              `Please enter a valid UK postcode (${cfg.postcodePlaceholder || "e.g. RG1 3EU"}).`,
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

    function showConfirmationCard(data) {
      if (!confirmCard) return;
      const titleEl = confirmCard.querySelector("[data-confirm-title]");
      const refEl = confirmCard.querySelector("[data-confirm-ref]");
      const estEl = confirmCard.querySelector("[data-confirm-estimate]");
      const msgEl = confirmCard.querySelector("[data-confirm-message]");
      const stepsEl = confirmCard.querySelector("[data-confirm-steps]");

      const refText =
        data.ref ||
        (data.id
          ? `REF-${String(data.id).slice(0, 8).toUpperCase()}`
          : "LOGGED");
      const low = data.estimate?.low;
      const high = data.estimate?.high;
      const isProject = data.estimate?.unit === "project";
      const estText =
        low != null && high != null
          ? `${fmt(low)}–${fmt(high)}${isProject ? " guide range" : "/month + VAT"}`
          : "Saved on file";

      if (titleEl) {
        titleEl.textContent = data.preview
          ? "Roof survey preview complete"
          : data.duplicate
            ? "Enquiry already logged"
            : "Enquiry received";
      }
      if (refEl) refEl.textContent = refText;
      if (estEl) estEl.textContent = estText;
      if (msgEl) {
        msgEl.textContent =
          data.confirmationMessage ||
          (data.outOfRegion
            ? "Thank you — your enquiry is logged. Your postcode is outside our currently live regional hubs, so we have recorded your brief for upcoming Wave 2 regional coverage."
            : "We've sent a confirmation email with your saved estimate and specification.");
      }
      if (stepsEl && !data.preview) {
        const steps = data.outOfRegion
          ? [
              "We've emailed a copy of your saved specification and guide range.",
              "Your postcode is logged for upcoming Wave 2 regional coverage.",
              "We will notify you when vetted local specialists open in your area.",
            ]
          : [
              "Check your inbox for your instant confirmation and saved estimate.",
              "We match your brief with up to 3 vetted local firms covering your postcode.",
              "Matched firms contact you using your preferred method for like-for-like quotes.",
            ];
        stepsEl.innerHTML = steps.map((s) => `<li>${s}</li>`).join("");
      }

      form.hidden = true;
      confirmCard.hidden = false;
      confirmCard.scrollIntoView({ behavior: "smooth", block: "nearest" });
    }

    const resetBtn = confirmCard?.querySelector("[data-confirm-reset]");
    if (resetBtn) {
      resetBtn.addEventListener("click", () => {
        if (confirmCard) confirmCard.hidden = true;
        form.reset();
        form.hidden = false;
        showStep("1");
        recalc();
      });
    }

    form.addEventListener("submit", async (e) => {
      e.preventDefault();
      setStatus("Submitting your enquiry…", "");
      if (submitBtn) submitBtn.disabled = true;

      const calc = calcImpl.readInputs(shell, cfg);
      const fd = new FormData(form);
      const payload = {
        tenant_id: cfg.tenantId,
        locationSlug: calc.locationSlug,
        premisesType: calc.premisesType,
        postcode: String(fd.get("postcode") || "").trim(),
        timeframe: String(fd.get("timeframe") || "within-30-days"),
        situation:
          cfg.calculatorType === "solar-battery"
            ? Number(calc.calculator.batteryKwh) > 0
              ? "solar-battery"
              : "new-solar"
            : String(fd.get("situation") || "").trim(),
        preferredContact: String(
          fd.get("preferredContact") || "email-first",
        ).trim(),
        notes: String(fd.get("notes") || "").trim(),
        companyName: String(fd.get("companyName") || "").trim(),
        contactName: String(fd.get("contactName") || "").trim(),
        email: String(fd.get("email") || "").trim(),
        phone: String(fd.get("phone") || "").trim(),
        website_url: String(fd.get("website_url") || ""),
        gdprConsent: Boolean(fd.get("gdprConsent")),
        consentText: cfg.consentText,
        sourcePath: window.location.pathname,
        attribution: getAttribution(),
        calculator: calc.calculator,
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
        setStatus("", "");
        if (confirmCard) {
          showConfirmationCard(data);
        } else {
          form.reset();
          showStep("1");
          setStatus(
            data.confirmationMessage || "Thank you — your enquiry is logged.",
            "is-ok",
          );
        }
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
