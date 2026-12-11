// src/results-desk.js
// Pure helpers for the Roxjaya Desk paste-and-approve results tool:
// parses copied official results.hyrox.com text, diffs candidates against
// roxjaya/data/results.json (showing only new records and faster PBs),
// and merges approved changes cleanly while updating the board date.

export function parseTimeToSeconds(raw) {
  const s = String(raw || "").trim();
  const m = s.match(/^(\d{1,2}):(\d{2})(?::(\d{2}))?$/);
  if (!m) return null;
  if (m[3] !== undefined) {
    const h = Number(m[1]);
    const min = Number(m[2]);
    const sec = Number(m[3]);
    if (min >= 60 || sec >= 60) return null;
    return h * 3600 + min * 60 + sec;
  }
  const min = Number(m[1]);
  const sec = Number(m[2]);
  if (sec >= 60) return null;
  return min * 60 + sec;
}

export function formatChipTime(seconds) {
  if (!Number.isFinite(seconds) || seconds <= 0) return "";
  const total = Math.round(seconds);
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  const pad = (n) => String(n).padStart(2, "0");
  return h > 0 ? `${h}:${pad(m)}:${pad(s)}` : `${m}:${pad(s)}`;
}

export function normalizeAthleteName(raw) {
  let s = String(raw || "")
    .replace(/\((?:INA|IDN)\)/gi, "")
    .replace(/\u200e|\u200f/g, "")
    .replace(/\s+/g, " ")
    .trim();
  if (!s) return "";

  // Doubles often appear as "First A Last A, First B Last B" (each side has spaces)
  // Singles from results.hyrox.com appear as "Surname, Firstname"
  const commaParts = s
    .split(",")
    .map((p) => p.trim())
    .filter(Boolean);
  if (commaParts.length === 2) {
    const [a, b] = commaParts;
    if (a.toLowerCase() === b.toLowerCase()) {
      s = a;
    } else if (a.includes(" ") && b.includes(" ")) {
      s = `${a} & ${b}`;
    } else {
      s = `${b} ${a}`;
    }
  }
  return s.replace(/\s+/g, " ").trim();
}

export function athleteKey(name) {
  return normalizeAthleteName(name)
    .toLowerCase()
    .replace(/&/g, " ")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

export function normalizeDivisionKey(raw) {
  const s = String(raw || "")
    .trim()
    .toLowerCase();
  if (!s) return "";
  if (
    s === "women" ||
    s === "men" ||
    s === "doubles-women" ||
    s === "doubles-men" ||
    s === "doubles-mixed" ||
    s === "relay"
  ) {
    return s;
  }
  if (s.includes("relay")) return "relay";
  if (s.includes("mixed")) return "doubles-mixed";
  if (s.includes("double") && s.includes("women")) return "doubles-women";
  if (s.includes("double") && s.includes("men")) return "doubles-men";
  if (s.includes("women")) return "women";
  if (s.includes("men")) return "men";
  return s;
}

export function extractSubCategory(category) {
  const c = String(category || "").toLowerCase();
  if (/\bpro\b/.test(c)) return "Pro";
  if (/\bopen\b/.test(c)) return "Open";
  if (/\bmixed\b/.test(c)) return "Mixed";
  if (/\bwomen\b/.test(c)) return "Women";
  if (/\bmen\b/.test(c)) return "Men";
  return "";
}

/**
 * Parse raw text copied from results.hyrox.com (or simple "Name  1:04:40" lines)
 * into structured candidate objects.
 */
export function parseOfficialResultsPaste(
  rawText,
  {
    division = "men",
    subCategory = "Open",
    event = "",
    date = "",
    city = "",
  } = {},
) {
  const text = String(rawText || "").replace(/\r\n?/g, "\n");
  const lines = text
    .split("\n")
    .map((l) => l.trim())
    .filter(Boolean);
  const out = [];
  const seen = new Set();

  const timeRe = /\b(\d{1,2}:\d{2}:\d{2}|\d{2}:\d{2})\b/;
  const agRe =
    /\b(16-24|25-29|30-34|35-39|40-44|45-49|50-54|55-59|60-64|65-69|70\+)\b/;

  const pushRow = (nameRaw, timeRaw, agRaw = "") => {
    const secs = parseTimeToSeconds(timeRaw);
    const athlete = normalizeAthleteName(nameRaw);
    if (!athlete || secs === null || secs < 2400 || secs > 18000) return;
    if (
      /^(athlete|athletes|name|rank|total|time|division|age group)$/i.test(
        athlete,
      )
    )
      return;
    const formatted = formatChipTime(secs);
    const dedupe = `${athleteKey(athlete)}|${formatted}`;
    if (seen.has(dedupe)) return;
    seen.add(dedupe);
    const agClean = agRaw ? agRaw.replace("-", "–") : "";
    const catParts = [subCategory, agClean ? `AG ${agClean}` : ""].filter(
      Boolean,
    );
    out.push({
      division,
      athlete,
      time: formatted,
      seconds: secs,
      category: catParts.join(" · "),
      event: String(event || "").trim(),
      date: String(date || "").trim(),
      city: String(city || "").trim(),
      source: "paste",
    });
  };

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    // Tab-separated row (most common when copying a table from results.hyrox.com)
    if (line.includes("\t")) {
      const cells = line
        .split("\t")
        .map((c) => c.trim())
        .filter(Boolean);
      const timeCell = [...cells].reverse().find((c) => timeRe.test(c));
      if (!timeCell) continue;
      const timeMatch = timeCell.match(timeRe);
      const agCell = cells.find((c) => agRe.test(c)) || "";
      const agMatch = agCell.match(agRe);
      const nameCell = cells.find(
        (c) =>
          c !== timeCell &&
          c !== agCell &&
          !/^\d+$/.test(c) &&
          !/^[-–—]$/.test(c) &&
          /[a-zA-Z]{2,}/.test(c),
      );
      if (nameCell && timeMatch) {
        pushRow(nameCell, timeMatch[1], agMatch ? agMatch[1] : "");
      }
      continue;
    }

    // Single line with inline time (e.g. "Tjandra, Standy (INA)  25-29  01:04:40")
    const tm = line.match(timeRe);
    if (tm) {
      const agm = line.match(agRe);
      const namePart = line
        .slice(0, tm.index)
        .replace(/^\d+\s+\d+\s+/, "")
        .replace(/^\d+\.?\s+/, "")
        .replace(agRe, "")
        .replace(/[-–—|]+$/, "")
        .trim();
      if (/[a-zA-Z]{2,}/.test(namePart)) {
        pushRow(namePart, tm[1], agm ? agm[1] : "");
        continue;
      }
    }

    // Multi-line block copied from results.hyrox.com cards:
    // Line contains "(INA)" or athlete name, followed within 1–4 lines by AG & Total time
    if (/\(INA\)/i.test(line) && !timeRe.test(line)) {
      let agFound = "";
      let timeFound = "";
      for (let j = i + 1; j <= Math.min(i + 5, lines.length - 1); j++) {
        if (/\(INA\)/i.test(lines[j])) break;
        if (!agFound) {
          const agm = lines[j].match(agRe);
          if (agm) agFound = agm[1];
        }
        const tm2 = lines[j].match(timeRe);
        if (tm2) {
          timeFound = tm2[1];
          break;
        }
      }
      if (timeFound) pushRow(line, timeFound, agFound);
    }
  }

  return out;
}

/**
 * Compare candidate results (from paste or athlete submissions) against the
 * current board and return ONLY changes: new national records and faster PBs
 * (plus faster new-to-board entries when an athlete isn't yet listed).
 */
export function diffAgainstBoard(board, candidates) {
  const divisions = board?.divisions || {};
  const changes = [];

  for (const raw of candidates || []) {
    const divKey = normalizeDivisionKey(raw.division);
    const div = divisions[divKey];
    if (!div) continue;
    const secs =
      typeof raw.seconds === "number"
        ? raw.seconds
        : parseTimeToSeconds(raw.time);
    const athlete = normalizeAthleteName(raw.athlete);
    if (!athlete || secs === null) continue;

    const existing = Array.isArray(div.results) ? div.results : [];
    const subCat = extractSubCategory(raw.category);
    const key = athleteKey(athlete);

    // Fastest existing time in same sub-category (exact match so relay Men/Women/Mixed never collide)
    const sameBucket = existing
      .filter((r) => extractSubCategory(r.category) === subCat)
      .map((r) => ({ r, s: parseTimeToSeconds(r.time) }))
      .filter((x) => x.s !== null)
      .sort((a, b) => a.s - b.s);

    const currentRecord = sameBucket[0] || null;

    // Athlete's existing best time in this division & sub-category (so Open PBs never mask Pro records/PBs)
    const athleteRows = existing
      .filter(
        (r) =>
          athleteKey(r.athlete) === key &&
          extractSubCategory(r.category) === subCat,
      )
      .map((r) => ({ r, s: parseTimeToSeconds(r.time) }))
      .filter((x) => x.s !== null)
      .sort((a, b) => a.s - b.s);
    const currentBest = athleteRows[0] || null;

    // Skip duplicates or slower times for athletes already on the board
    if (currentBest && secs >= currentBest.s) continue;

    const isNewRecord = !currentRecord || secs < currentRecord.s;
    if (!isNewRecord && !currentBest && raw.source !== "submission") continue;
    let changeType = "new_pb";
    let reason = "New athlete PB for the board";
    let previousTime = null;

    if (isNewRecord) {
      changeType = "new_record";
      previousTime = currentRecord ? currentRecord.r.time : null;
      reason = currentRecord
        ? `New ${subCat || div.label} record (beats ${currentRecord.r.time} by ${currentRecord.r.athlete})`
        : `First verified ${subCat || div.label} time`;
    } else if (currentBest) {
      changeType = "faster_pb";
      previousTime = currentBest.r.time;
      reason = `Faster PB (was ${currentBest.r.time})`;
    }

    changes.push({
      id: raw.id || `${divKey}:${key}:${formatChipTime(secs)}`,
      submissionId: raw.submissionId || null,
      source: raw.source || "paste",
      division: divKey,
      divisionLabel: div.label || divKey,
      athlete,
      time: formatChipTime(secs),
      seconds: secs,
      category: raw.category || subCat || "",
      event: raw.event || "",
      date: raw.date || "",
      city: raw.city || "",
      proof_url: raw.proof_url || "",
      changeType,
      isRecord: isNewRecord,
      previousTime,
      reason,
    });
  }

  return changes.sort((a, b) => {
    if (a.isRecord !== b.isRecord) return a.isRecord ? -1 : 1;
    return a.seconds - b.seconds;
  });
}

/**
 * Merge approved changes into a deep-cloned copy of the board, updating
 * national-record labels, sorting each division fastest-first, and setting `updated`.
 */
export function applyBoardChanges(board, approvedChanges, updatedDate) {
  const next = JSON.parse(JSON.stringify(board || { divisions: {} }));
  if (!next.divisions || typeof next.divisions !== "object")
    next.divisions = {};

  for (const ch of approvedChanges || []) {
    const divKey = normalizeDivisionKey(ch.division);
    const div = next.divisions[divKey];
    if (!div) continue;
    if (!Array.isArray(div.results)) div.results = [];

    const secs = parseTimeToSeconds(ch.time);
    const athlete = normalizeAthleteName(ch.athlete);
    if (!athlete || secs === null) continue;
    const formattedTime = formatChipTime(secs);
    const subCat = extractSubCategory(ch.category);

    // Only grant national record if strictly faster than every existing row in the same sub-category
    const bucketTimes = div.results
      .filter((r) => extractSubCategory(r.category) === subCat)
      .map((r) => parseTimeToSeconds(r.time))
      .filter((s) => s !== null);
    const bucketFastest = bucketTimes.length ? Math.min(...bucketTimes) : null;
    const actuallyRecord =
      Boolean(ch.isRecord) && (bucketFastest === null || secs < bucketFastest);

    // Demote previous national record label ONLY in the exact same sub-category
    if (actuallyRecord) {
      for (const row of div.results) {
        if (
          extractSubCategory(row.category) === subCat &&
          /national record/i.test(String(row.category || "")) &&
          !/former national record/i.test(String(row.category || ""))
        ) {
          row.category = String(row.category).replace(
            /national record/i,
            "former national record",
          );
        }
      }
    }

    let category = String(ch.category || "").trim();
    if (actuallyRecord && !/national record/i.test(category)) {
      category = category ? `${category} · national record` : "national record";
    } else if (!actuallyRecord && /national record/i.test(category)) {
      category = category
        .replace(/\s*·\s*national record/i, "")
        .replace(/national record/i, "")
        .trim();
    }

    const exists = div.results.some(
      (r) =>
        athleteKey(r.athlete) === athleteKey(athlete) &&
        formatChipTime(parseTimeToSeconds(r.time)) === formattedTime &&
        String(r.event || "").toLowerCase() ===
          String(ch.event || "").toLowerCase(),
    );
    if (!exists) {
      div.results.push({
        athlete,
        time: formattedTime,
        category,
        event: String(ch.event || "").trim(),
        date: String(ch.date || "").trim(),
        city: String(ch.city || "").trim(),
      });
    }

    div.results.sort((a, b) => {
      const sa = parseTimeToSeconds(a.time) ?? Number.MAX_SAFE_INTEGER;
      const sb = parseTimeToSeconds(b.time) ?? Number.MAX_SAFE_INTEGER;
      return sa - sb;
    });
  }

  const isoToday = new Date().toISOString().slice(0, 10);
  next.updated = /^\d{4}-\d{2}-\d{2}$/.test(String(updatedDate || ""))
    ? String(updatedDate)
    : isoToday;

  return next;
}
