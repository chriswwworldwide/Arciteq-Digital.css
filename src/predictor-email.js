// src/predictor-email.js
// Text email for the race predictor's "email it to yourself" box: turns the
// sanitised predictor submission payload into { subject, body }. Pure, no IO.

export function fmtClock(secs) {
  const n = Math.round(Number(secs));
  if (!Number.isFinite(n) || n <= 0) return "";
  const h = Math.floor(n / 3600);
  const m = Math.floor((n % 3600) / 60);
  const s = n % 60;
  return h
    ? `${h}:${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`
    : `${m}:${String(s).padStart(2, "0")}`;
}

// The payload is visitor-supplied, so text fields are kept short and anything
// that looks like a link or address is dropped rather than mailed on.
const LINKISH =
  /(https?:|www\.|@|\.[a-z]{2,}\/|\b[a-z0-9-]+\.(com|net|org|io|co|xyz|ru|info|biz|link|me)\b)/i;

export function cleanText(v, max) {
  const s = String(v ?? "")
    .replace(/\s+/g, " ")
    .trim();
  if (!s || s.length > max || LINKISH.test(s)) return "";
  return s;
}

export function buildPredictorCardEmail({ payload, brand }) {
  const p = payload || {};
  const who = String(brand || "your coach");
  const race = cleanText(p.race, 60) || "your next HYROX";
  const dates = cleanText(p.race_dates, 40);
  const verdict = cleanText(p.verdict, 200);
  const division = cleanText(p.division, 40);
  const total = fmtClock(p.predicted_s);
  const lines = [
    "Here's your HYROX split card.",
    "",
    `${race}${dates ? ` (${dates})` : ""}`,
  ];
  if (total) lines.push(`Predicted finish: ${total}`);
  if (verdict) lines.push(verdict);
  if (division) lines.push(`Division: ${division}`);
  const mine = fmtClock(p.my_prediction_s);
  if (mine) lines.push(`Your own guess: ${mine}`);

  const splits = [
    ["Run (8 x 1km)", p.run_s],
    ["Stations (all eight)", p.station_s],
    ["Roxzone (transitions)", p.roxzone_s],
  ].filter(([, v]) => fmtClock(v));
  if (splits.length) {
    lines.push("", "Where the time goes:");
    for (const [label, v] of splits) lines.push(`- ${label}: ${fmtClock(v)}`);
  }

  const next = (Array.isArray(p.predictions) ? p.predictions : [])
    .map((r) => cleanText(r, 90))
    .filter((r) => r && !r.startsWith("[object"))
    .slice(0, 8);
  if (next.length) {
    lines.push("", "Same you, next races:");
    for (const r of next) lines.push(`- ${r}`);
  }

  lines.push(
    "",
    `${who} has a copy too, so if the number needs talking through, you'll hear from them.`,
  );
  return {
    subject: `Your HYROX split card: ${total ? `${total} at ` : ""}${race}`,
    body: lines.join("\n"),
  };
}
