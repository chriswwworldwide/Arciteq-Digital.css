// src/leadgen-calculator.js
// Sector-pluggable cost & compliance calculator engine for vertical: "leadgen".
// Hub #1 uses "office-cleaning" (strict B2B-only). Future hubs add their own
// calculatorType ("septic-compliance", "conservatory-roof") without changing
// the shared chassis.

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
    monthlyEstimate: { low: monthlyLow, high: monthlyHigh },
    annualEstimate: { low: monthlyLow * 12, high: monthlyHigh * 12 },
  };
}

export function runLeadgenCalculator(calculatorType, input, options) {
  if (calculatorType === "office-cleaning") {
    return calculateOfficeCleaningEstimate(input, options);
  }
  return {
    ok: false,
    blockedReason: "unsupported",
    message: `Unsupported calculator type: ${String(calculatorType || "")}`,
  };
}

export { ADDON_MONTHLY_GBP };
