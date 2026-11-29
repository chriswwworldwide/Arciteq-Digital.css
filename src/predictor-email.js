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

export function buildPredictorCardEmail({ payload, brand }) {
  const p = payload || {};
  const who = String(brand || "your coach");
  const race = String(p.race || "your next HYROX");
  const total = fmtClock(p.predicted_s);
  const lines = [
    "Here's your HYROX split card.",
    "",
    `${race}${p.race_dates ? ` (${p.race_dates})` : ""}`,
  ];
  if (total) lines.push(`Predicted finish: ${total}`);
  if (p.verdict) lines.push(String(p.verdict));
  if (p.division) lines.push(`Division: ${p.division}`);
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
    .map((r) => String(r || "").trim())
    .filter((r) => r && !r.startsWith("[object"));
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
