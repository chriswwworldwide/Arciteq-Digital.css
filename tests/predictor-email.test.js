// tests/predictor-email.test.js
import { describe, it, expect } from "vitest";
import { buildPredictorCardEmail, fmtClock } from "../src/predictor-email.js";
import { sanitizeProfile } from "../src/lead-profile.js";

describe("fmtClock", () => {
  it("formats h:mm:ss and m:ss", () => {
    expect(fmtClock(5025)).toBe("1:23:45");
    expect(fmtClock(305)).toBe("5:05");
    expect(fmtClock(null)).toBe("");
  });
});

describe("buildPredictorCardEmail", () => {
  const payload = sanitizeProfile({
    race: "HYROX Jakarta",
    race_dates: "Feb 2027",
    predicted_s: 5025,
    verdict: "Mid-pack, where races are won.",
    division: "Women Open",
    my_prediction_s: 4980,
    run_s: 2700,
    station_s: 2000,
    roxzone_s: 325,
    predictions: ["HYROX Jakarta (Feb 2027): 1:23:45", "HYROX Seoul: 1:22:10"],
  });

  it("puts the finish time and race in the subject", () => {
    const { subject } = buildPredictorCardEmail({ payload, brand: "Roxjaya" });
    expect(subject).toBe("Your HYROX split card: 1:23:45 at HYROX Jakarta");
  });

  it("lists splits, next races and the coach copy line", () => {
    const { body } = buildPredictorCardEmail({ payload, brand: "Roxjaya" });
    expect(body).toContain("Predicted finish: 1:23:45");
    expect(body).toContain("Your own guess: 1:23:00");
    expect(body).toContain("- Run (8 x 1km): 45:00");
    expect(body).toContain("- HYROX Seoul: 1:22:10");
    expect(body).toContain("Roxjaya has a copy too");
  });

  it("drops object rows sent by older predictor pages", () => {
    const old = sanitizeProfile({
      race: "HYROX London",
      predictions: [{ race: "x" }],
    });
    const { body, subject } = buildPredictorCardEmail({
      payload: old,
      brand: "B",
    });
    expect(body).not.toContain("[object");
    expect(subject).toBe("Your HYROX split card: HYROX London");
  });

  it("drops link-like or overlong text from the visitor payload", () => {
    const bad = sanitizeProfile({
      race: "Win a prize at http://spam.example",
      verdict: "x".repeat(300),
      predictions: ["Claim at spam.com: 1:00:00", "HYROX Seoul: 1:22:10"],
      predicted_s: 5025,
    });
    const { body, subject } = buildPredictorCardEmail({
      payload: bad,
      brand: "B",
    });
    expect(body).not.toMatch(/spam|xxxx/);
    expect(body).toContain("- HYROX Seoul: 1:22:10");
    expect(subject).toBe("Your HYROX split card: 1:23:45 at your next HYROX");
  });
});
