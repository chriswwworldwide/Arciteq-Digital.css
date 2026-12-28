export const SOLAR_SYSTEM_SIZES = [3.6, 4.8, 6, 8];
export const SOLAR_BATTERY_SIZES = [0, 5, 10, 15];

export const SOLAR_SYSTEM_OPTIONS = {
  3.6: {
    title: "Small home (1–2 bedrooms)",
    detail: "3.6 kW · About 8 panels",
  },
  4.8: { title: "Typical 3-bedroom home", detail: "4.8 kW · About 11 panels" },
  6: { title: "Larger 3–4-bedroom home", detail: "6 kW · About 14 panels" },
  8: {
    title: "4+ bedrooms or high energy use",
    detail: "8 kW · About 18 panels",
  },
};

export const SOLAR_BATTERY_OPTIONS = {
  0: { title: "No battery", detail: "Use solar as it’s made" },
  5: { title: "Small battery (5 kWh)", detail: "Light evening use" },
  10: {
    title: "Medium battery (10 kWh)",
    detail: "Typical evening and overnight use",
  },
  15: {
    title: "Large battery (15 kWh)",
    detail: "Higher electricity use after dark",
  },
};

export const SOLAR_ROOF_ASPECTS = {
  south: { label: "South", yieldFactor: 1 },
  "south-east-west": { label: "South-east or south-west", yieldFactor: 0.94 },
  "east-west": { label: "East or west", yieldFactor: 0.84 },
  flat: { label: "Flat roof", yieldFactor: 0.88 },
  "not-sure": {
    label: "Not sure (we’ll check at the survey)",
    yieldFactor: 0.92,
  },
};

export const SOLAR_PROPERTY_TYPES = {
  "semi-detached": { label: "Semi-detached", costFactor: 1 },
  terraced: { label: "Terraced", costFactor: 1.04 },
  detached: { label: "Detached", costFactor: 1.06 },
  bungalow: { label: "Bungalow", costFactor: 0.96 },
};

export const SOLAR_DEFAULTS = {
  systemSizeKw: 4.8,
  batteryKwh: 10,
  roofAspect: "south",
  propertyType: "semi-detached",
  evCharger: false,
};

export function calculateSolarBatteryEstimate(input = {}, options = {}) {
  const preset = (value, allowed, fallback) => {
    const n =
      typeof value === "number" || (typeof value === "string" && value.trim())
        ? Number(value)
        : NaN;
    return allowed.includes(n) ? n : fallback;
  };
  const systemSizeKw = preset(
    input.systemSizeKw,
    SOLAR_SYSTEM_SIZES,
    SOLAR_DEFAULTS.systemSizeKw,
  );
  const batteryKwh = preset(
    input.batteryKwh,
    SOLAR_BATTERY_SIZES,
    SOLAR_DEFAULTS.batteryKwh,
  );
  const roofAspect =
    typeof input.roofAspect === "string" &&
    Object.hasOwn(SOLAR_ROOF_ASPECTS, input.roofAspect)
      ? input.roofAspect
      : SOLAR_DEFAULTS.roofAspect;
  const propertyType =
    typeof input.propertyType === "string" &&
    Object.hasOwn(SOLAR_PROPERTY_TYPES, input.propertyType)
      ? input.propertyType
      : SOLAR_DEFAULTS.propertyType;
  const evCharger = input.evCharger === true;

  const baseLow = Number(options.projectLow ?? options.low) || 8500;
  const baseHigh = Number(options.projectHigh ?? options.high) || 11500;
  const roofFactor = roofAspect === "flat" ? 1.1 : 1;
  const propertyFactor =
    SOLAR_PROPERTY_TYPES[propertyType].costFactor * roofFactor;
  const batteryCosts = {
    0: [0, 0],
    5: [2000, 2800],
    10: [3200, 4300],
    15: [4500, 6000],
  };
  const [batteryLow, batteryHigh] = batteryCosts[batteryKwh];
  const roundHundred = (n) => Math.round(n / 100) * 100;
  const sizeFactor = Math.pow(systemSizeKw / SOLAR_DEFAULTS.systemSizeKw, 0.65);
  const low = roundHundred(
    ((baseLow - 3200) * sizeFactor + batteryLow) * propertyFactor +
      (evCharger ? 850 : 0),
  );
  const high = roundHundred(
    ((baseHigh - 4300) * sizeFactor + batteryHigh) * propertyFactor +
      (evCharger ? 1300 : 0),
  );

  const annualGenerationKwh = Math.round(
    systemSizeKw * 900 * SOLAR_ROOF_ASPECTS[roofAspect].yieldFactor,
  );
  const selfUse = {
    0: [0.25, 0.4],
    5: [0.38, 0.55],
    10: [0.45, 0.65],
    15: [0.48, 0.7],
  };
  const [useLow, useHigh] = selfUse[batteryKwh];
  const annualSavings = {
    low: Math.round(
      annualGenerationKwh * (0.24 * useLow + 0.06 * (1 - useLow)),
    ),
    high: Math.round(
      annualGenerationKwh * (0.29 * useHigh + 0.12 * (1 - useHigh)),
    ),
  };

  return {
    ok: true,
    calculatorType: "solar-battery",
    currency: "GBP",
    inputs: { systemSizeKw, batteryKwh, roofAspect, evCharger, propertyType },
    estimate: { low, high, unit: "project" },
    monthlyEstimate: { low, high },
    panelCount: Math.ceil(systemSizeKw / 0.45),
    annualGenerationKwh,
    annualSavings,
    paybackYears: {
      low: Math.ceil(low / annualSavings.high),
      high: Math.ceil(high / annualSavings.low),
    },
    surveyHeadline:
      roofAspect === "flat"
        ? "Check flat-roof loading before you install"
        : "Find out what your roof can generate",
    surveyDetail:
      roofAspect === "flat"
        ? "A survey checks roof condition, drainage, mounting loads and wind exposure."
        : "A survey checks usable roof space, shading, scaffolding and wind exposure.",
  };
}

export function formatSolarBatteryResult(result) {
  const number = (n) => n.toLocaleString("en-GB");
  const money = ({ low, high }) => `£${number(low)}–£${number(high)}`;
  const { systemSizeKw, batteryKwh, evCharger } = result.inputs;
  const price = money(result.estimate);
  return {
    price,
    panels: `About ${result.panelCount} panels`,
    generation: `${number(result.annualGenerationKwh)} kWh/yr`,
    savings: `${money(result.annualSavings)}/yr`,
    payback: `${result.paybackYears.low}–${result.paybackYears.high} years`,
    headline: result.surveyHeadline,
    detail: result.surveyDetail,
    summary: [
      `${systemSizeKw} kW solar`,
      batteryKwh ? `${batteryKwh} kWh battery` : "No battery",
      evCharger ? "With electric car charger" : "No electric car charger",
      price,
    ].join(" · "),
  };
}
