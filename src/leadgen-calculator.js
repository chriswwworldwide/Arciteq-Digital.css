// src/leadgen-calculator.js
// Sector-pluggable cost & compliance calculator engine for vertical: "leadgen".
// Hub #1 uses "office-cleaning" (strict B2B-only). Future hubs add their own
// calculatorType ("septic-compliance", "conservatory-roof") without changing
// the shared chassis.

import { calculateSolarBatteryEstimate } from "../leadgen-chassis/solar-battery.js";

const PREMISES_MULTIPLIER = {
  office: 1.0,
  coworking: 1.08,
  clinic: 1.18,
  "warehouse-office": 1.05,
  showroom: 1.06,
  domestic: 0,
};

const ADDON_MONTHLY_GBP = {
  consumables: { low: 45, high: 95, label: "Washroom & kitchen consumables" },
  "deep-clean": { low: 85, high: 160, label: "Quarterly deep clean allowance" },
  windows: {
    low: 55,
    high: 120,
    label: "Internal glass & partition polishing",
  },
  "carpet-care": {
    low: 60,
    high: 130,
    label: "Periodic carpet & upholstery care",
  },
  "key-holding": {
    low: 30,
    high: 65,
    label: "Out-of-hours alarm & key-holding",
  },
};

function clampInt(value, min, max, fallback) {
  const n = Number.parseInt(String(value ?? ""), 10);
  if (!Number.isFinite(n)) return fallback;
  return Math.max(min, Math.min(max, n));
}

export function calculateOfficeCleaningEstimate(input = {}, options = {}) {
  const premisesType = String(input.premisesType || "office")
    .trim()
    .toLowerCase();

  // Strict B2B-only filter: block domestic / residential house-cleaning noise.
  if (
    premisesType === "domestic" ||
    premisesType === "residential" ||
    premisesType === "home"
  ) {
    return {
      ok: false,
      blockedReason: "domestic",
      message:
        "This service is strictly for commercial offices and business premises. We do not quote for domestic house cleaning or end-of-tenancy residential work.",
    };
  }

  const sizeMode = String(input.sizeMode || "sqft").toLowerCase();
  const desks = clampInt(input.desks, 4, 1500, 25);
  const sqFt =
    sizeMode === "desks"
      ? clampInt(desks * 100, 400, 150000, 2500)
      : clampInt(input.sqFt, 400, 150000, 2500);

  const visitsPerWeek = clampInt(input.visitsPerWeek, 1, 7, 5);
  const washrooms = clampInt(input.washrooms, 0, 40, 2);
  const kitchens = clampInt(input.kitchens, 0, 20, 1);
  const outOfHours = Boolean(input.outOfHours);

  const regionalHourlyLow = Number(options.hourlyLow) || 19.5;
  const regionalHourlyHigh = Number(options.hourlyHigh) || 26.5;

  // Commercial productivity baseline: ~1,250–1,650 sq ft per cleaner-hour,
  // plus ~12 mins per washroom and ~10 mins per kitchen/breakout area.
  const baseHoursPerVisit = sqFt / 1450 + washrooms * 0.2 + kitchens * 0.17;
  const minHoursPerVisit = Math.max(1.5, Math.round(baseHoursPerVisit * 2) / 2);
  const hoursLow = Math.max(1.5, +(minHoursPerVisit * 0.9).toFixed(1));
  const hoursHigh = Math.max(2.0, +(minHoursPerVisit * 1.15).toFixed(1));

  const premisesFactor = PREMISES_MULTIPLIER[premisesType] || 1.0;
  const oohFactor = outOfHours ? 1.07 : 1.0;

  // Volume discount on larger regular contracts (5+ visits or >8,000 sq ft)
  const scaleFactor = sqFt >= 10000 ? 0.92 : sqFt >= 5000 ? 0.96 : 1.0;

  const monthlyVisits = (visitsPerWeek * 52) / 12;

  const selectedAddons = Array.isArray(input.addons)
    ? input.addons
        .map((a) =>
          String(a || "")
            .trim()
            .toLowerCase(),
        )
        .filter((a) => Boolean(ADDON_MONTHLY_GBP[a]))
    : [];

  let addonsLow = 0;
  let addonsHigh = 0;
  for (const key of selectedAddons) {
    addonsLow += ADDON_MONTHLY_GBP[key].low;
    addonsHigh += ADDON_MONTHLY_GBP[key].high;
  }

  const rawMonthlyLow =
    hoursLow *
      monthlyVisits *
      regionalHourlyLow *
      premisesFactor *
      oohFactor *
      scaleFactor +
    addonsLow;
  const rawMonthlyHigh =
    hoursHigh *
      monthlyVisits *
      regionalHourlyHigh *
      premisesFactor *
      oohFactor *
      scaleFactor +
    addonsHigh;

  const monthlyLow = Math.max(240, Math.round(rawMonthlyLow / 10) * 10);
  const monthlyHigh = Math.max(
    monthlyLow + 80,
    Math.round(rawMonthlyHigh / 10) * 10,
  );

  return {
    ok: true,
    calculatorType: "office-cleaning",
    currency: "GBP",
    inputs: {
      premisesType,
      sizeMode,
      sqFt,
      desks: sizeMode === "desks" ? desks : Math.round(sqFt / 100),
      visitsPerWeek,
      washrooms,
      kitchens,
      outOfHours,
      addons: selectedAddons,
    },
    hoursPerVisit: { low: hoursLow, high: hoursHigh },
    monthlyHours: {
      low: Math.round(hoursLow * monthlyVisits),
      high: Math.round(hoursHigh * monthlyVisits),
    },
    hourlyRateBand: { low: regionalHourlyLow, high: regionalHourlyHigh },
    estimate: { low: monthlyLow, high: monthlyHigh, unit: "month" },
    monthlyEstimate: { low: monthlyLow, high: monthlyHigh },
    annualEstimate: { low: monthlyLow * 12, high: monthlyHigh * 12 },
  };
}

// Sector-agnostic one-off project estimator used by homeowner/project hubs
// (e.g. septic tank upgrades, conservatory warm-roof replacements) unless a
// dedicated calculatorType handler is registered.
export function calculateProjectEstimate(input = {}, options = {}) {
  const projectScope = String(input.projectScope || "standard")
    .trim()
    .toLowerCase();
  const propertySize = String(input.propertySize || "medium")
    .trim()
    .toLowerCase();

  const sizeMultiplier =
    propertySize === "small" ? 0.85 : propertySize === "large" ? 1.25 : 1.0;
  const scopeMultiplier =
    projectScope === "full-upgrade"
      ? 1.2
      : projectScope === "survey-only"
        ? 0.75
        : 1.0;

  const baseLow =
    Number(options.projectLow ?? options.low ?? options.hourlyLow) || 4500;
  const baseHigh =
    Number(options.projectHigh ?? options.high ?? options.hourlyHigh) || 9500;

  const low = Math.max(
    500,
    Math.round((baseLow * sizeMultiplier * scopeMultiplier) / 50) * 50,
  );
  const high = Math.max(
    low + 500,
    Math.round((baseHigh * sizeMultiplier * scopeMultiplier) / 50) * 50,
  );

  return {
    ok: true,
    calculatorType: String(input.calculatorType || "project-estimate"),
    currency: "GBP",
    inputs: {
      projectScope,
      propertySize,
    },
    estimate: { low, high, unit: "project" },
    monthlyEstimate: { low, high },
  };
}

export function calculateSepticGbrEstimate(input = {}, options = {}) {
  const bedrooms = Math.max(1, Math.min(12, Number(input.bedrooms) || 4));
  const dischargeType = String(input.dischargeType || "watercourse")
    .trim()
    .toLowerCase();
  const tankAge = String(input.tankAge || "pre-2000")
    .trim()
    .toLowerCase();
  const groundType = String(input.groundType || "unknown")
    .trim()
    .toLowerCase();
  const projectScope = String(input.projectScope || "full-stp-upgrade")
    .trim()
    .toLowerCase();

  // British Water Flows & Loads (4th Ed): 1-3 bed -> 6 PE, 4 bed -> 6 PE, 5-6 bed -> 8 PE, 7+ bed -> 12 PE
  const recommendedPe = bedrooms <= 4 ? 6 : bedrooms <= 6 ? 8 : 12;

  let complianceStatus = "likely-compliant";
  let complianceHeadline =
    "Likely compliant under England's 2020 General Binding Rules (subject to maintenance)";
  let complianceDetail =
    "In England, septic tanks discharging to a compliant BS 6297 drainage field (or sealed cesspools) remain permitted if maintained, structurally sound, and outside Source Protection Zone 1. Properties in Wales (NRW) or Scotland (SEPA) require separate registration or permits.";

  if (dischargeType === "watercourse" || dischargeType === "soakaway-pit") {
    complianceStatus = "action-required";
    complianceHeadline =
      dischargeType === "soakaway-pit"
        ? "Soakaway pit non-compliant — upgrade or BS 6297 drainage field required"
        : "Upgrade required in England under Environment Agency General Binding Rules (2020)";
    complianceDetail =
      dischargeType === "soakaway-pit"
        ? "Deep brick soakaway pits and crate soakaways do not meet BS 6297 or Building Regulations Part H for foul sewage. Replace with a compliant BS 6297 drainage field (in permeable ground) or upgrade to a BS EN 12566-3 sewage treatment plant discharging to a compliant watercourse or BS 6297 drainage field — never into an old soakaway pit."
        : "In England, septic tanks can no longer discharge directly to a ditch, stream, or watercourse — upgrade to a BS EN 12566-3 sewage treatment plant or compliant drainage field. Properties in Wales (NRW) or Scotland (SEPA) follow separate registration/permit rules.";
  } else if (
    dischargeType === "unknown" ||
    tankAge === "pre-2000" ||
    tankAge === "unknown" ||
    (dischargeType !== "cesspool" &&
      (groundType === "clay" || groundType === "unknown"))
  ) {
    complianceStatus = "survey-recommended";
    complianceHeadline =
      "Drainage & compliance survey recommended before quoting";
    complianceDetail =
      "Pre-2000 tanks, heavy clay soils, or unverified outlets, tank ages, or ground percolation often fail homebuyer surveys. A site inspection confirms requirements under England's General Binding Rules (or NRW in Wales / SEPA in Scotland).";
  }

  const baseLow = Number(options.projectLow ?? options.low) || 9500;
  const baseHigh = Number(options.projectHigh ?? options.high) || 17500;

  let low;
  let high;
  if (projectScope === "survey-inspection") {
    low = 350;
    high = bedrooms >= 6 ? 750 : 650;
  } else if (projectScope === "drainage-field") {
    const peFactor =
      recommendedPe >= 12 ? 1.3 : recommendedPe >= 8 ? 1.15 : 1.0;
    const clayFactor = groundType === "clay" ? 1.2 : 1.0;
    low = Math.round((4500 * peFactor * clayFactor) / 50) * 50;
    high = Math.round((8500 * peFactor * clayFactor) / 50) * 50;
  } else {
    const peFactor =
      recommendedPe >= 12 ? 1.35 : recommendedPe >= 8 ? 1.16 : 1.0;
    const clayFactor = groundType === "clay" ? 1.12 : 1.0;
    const ageFactor = tankAge === "pre-2000" ? 1.06 : 1.0;
    const factor = peFactor * clayFactor * ageFactor;
    low = Math.max(5500, Math.round((baseLow * factor) / 100) * 100);
    high = Math.max(low + 2000, Math.round((baseHigh * factor) / 100) * 100);
  }

  return {
    ok: true,
    calculatorType: "septic-gbr",
    currency: "GBP",
    inputs: {
      bedrooms,
      recommendedPe,
      dischargeType,
      tankAge,
      groundType,
      projectScope,
      complianceStatus,
    },
    recommendedPe,
    complianceStatus,
    complianceHeadline,
    complianceDetail,
    estimate: { low, high, unit: "project" },
    monthlyEstimate: { low, high },
  };
}

/**
 * Conservatory Warm-Roof Replacement cost & Building Regulations calculator.
 * Used by Hub #3 (WarmRoof UK) and any future conservatory/glazed-extension hubs.
 */
export function calculateConservatoryRoofEstimate(input = {}, options = {}) {
  const conservatoryStyle = String(input.conservatoryStyle || "edwardian")
    .trim()
    .toLowerCase();
  const footprintSqm = Math.max(
    6,
    Math.min(45, Math.round(Number(input.footprintSqm || 12))),
  );
  const currentRoof = String(input.currentRoof || "polycarbonate")
    .trim()
    .toLowerCase();
  const roofType = String(input.roofType || "tiled-warm")
    .trim()
    .toLowerCase();
  const frameFinish = String(input.frameFinish || "plastered-standard")
    .trim()
    .toLowerCase();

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

  const isSolidOrHybrid = roofType !== "thermal-glass";
  const effectiveFinish = isSolidOrHybrid
    ? frameFinish
    : frameFinish === "frame-upgrade"
      ? "frame-upgrade"
      : "glass-swap";

  const styleFactor = styleFactorMap[conservatoryStyle] || 1.0;
  const roofFactor = roofTypeFactorMap[roofType] || 1.0;
  const finishFactor = isSolidOrHybrid
    ? finishFactorMap[frameFinish] || 1.0
    : effectiveFinish === "frame-upgrade"
      ? 1.22
      : 1.0;
  const sizeFactor = Math.pow(footprintSqm / 12, 0.72);

  const baseLow = Number(options.projectLow ?? options.low) || 6200;
  const baseHigh = Number(options.projectHigh ?? options.high) || 9600;

  const combined = styleFactor * roofFactor * finishFactor * sizeFactor;
  const low = Math.max(3800, Math.round((baseLow * combined) / 100) * 100);
  const high = Math.max(
    low + 1500,
    Math.round((baseHigh * combined) / 100) * 100,
  );

  const isOver30Sqm = footprintSqm > 30;
  const needsRegs = isSolidOrHybrid || isOver30Sqm;
  const needsFrameCheck =
    frameFinish === "frame-upgrade" || currentRoof === "leaking-damaged";

  let buildingRegsStatus = needsRegs ? "regs-required" : "likely-exempt";
  let buildingRegsHeadline = isSolidOrHybrid
    ? "Building Regulations sign-off required in England & Wales (usually handled by installer)"
    : isOver30Sqm
      ? "Building Regulations approval required (over 30 m² floor area in England & Wales)"
      : "Like-for-like thermal glass swap — normally Building Regulations exempt in England & Wales";
  let buildingRegsDetail = isSolidOrHybrid
    ? "Switching from polycarbonate or glass to a solid or hybrid warm roof changes structural load and thermal performance, so Building Control sign-off (LABC, Assent, or local council) is required in England & Wales. Reputable installers include this and inspect existing window frames for load capacity on survey. Properties in Scotland require a separate Building Warrant."
    : isOver30Sqm
      ? "Conservatory Building Regulations exemption in England & Wales only applies to ground-level conservatories up to 30 m² floor area. Over 30 m², even a thermal glass roof replacement requires Building Control sign-off (or a Building Warrant in Scotland)."
      : "Replacing polycarbonate or older glazing with modern solar-control thermal glass typically retains conservatory Building Regulations exemption in England & Wales for conservatories up to 30 m² where external-grade doors separate the house and heating is independently controlled. Properties in Scotland follow separate Building Warrant rules.";

  if (needsFrameCheck) {
    buildingRegsDetail +=
      " A structural load check of your existing frames and dwarf walls is recommended before ordering.";
  }

  const uValueTarget = isSolidOrHybrid
    ? "0.15–0.18 W/m²K (warm solid roof)"
    : "1.0–1.2 W/m²K (solar-control thermal glass)";
  const typicalInstallDays =
    roofType === "thermal-glass"
      ? "1–2 days"
      : conservatoryStyle === "p-shape" || frameFinish === "frame-upgrade"
        ? "5–7 days"
        : "3–5 days";

  return {
    ok: true,
    calculatorType: "conservatory-roof",
    currency: "GBP",
    inputs: {
      conservatoryStyle,
      footprintSqm,
      currentRoof,
      roofType,
      frameFinish: effectiveFinish,
      buildingRegsStatus,
    },
    buildingRegsStatus,
    buildingRegsHeadline,
    buildingRegsDetail,
    uValueTarget,
    typicalInstallDays,
    estimate: { low, high, unit: "project" },
    monthlyEstimate: { low, high },
  };
}

const CALCULATOR_REGISTRY = new Map([
  ["office-cleaning", calculateOfficeCleaningEstimate],
  ["project-estimate", calculateProjectEstimate],
  ["septic-gbr", calculateSepticGbrEstimate],
  ["conservatory-roof", calculateConservatoryRoofEstimate],
  ["solar-battery", calculateSolarBatteryEstimate],
]);

export function registerLeadgenCalculator(calculatorType, fn) {
  if (calculatorType && typeof fn === "function") {
    CALCULATOR_REGISTRY.set(String(calculatorType), fn);
  }
}

export function runLeadgenCalculator(calculatorType, input, options) {
  const type = String(calculatorType || "");
  const handler = CALCULATOR_REGISTRY.get(type);
  if (handler) {
    return handler({ ...(input || {}), calculatorType: type }, options);
  }
  return {
    ok: false,
    blockedReason: "unsupported",
    message: `Unsupported calculator type: ${type}`,
  };
}

export { ADDON_MONTHLY_GBP, calculateSolarBatteryEstimate };
