// Client controller for Dina's Desk paste-and-approve results tool.
// Fetches /api/desk/results/queue, diffs pasted official results + pending
// athlete submissions against the current board, and posts one Approve call.

const $ = (id) => document.getElementById(id);

let currentBoard = null;
let pendingSubmissions = [];
let currentChanges = [];

function esc(s) {
  return String(s ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function parseTimeToSeconds(raw) {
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

function formatChipTime(seconds) {
  if (!Number.isFinite(seconds) || seconds <= 0) return "";
  const total = Math.round(seconds);
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  const pad = (n) => String(n).padStart(2, "0");
  return h > 0 ? `${h}:${pad(m)}:${pad(s)}` : `${m}:${pad(s)}`;
}

function normalizeAthleteName(raw) {
  let s = String(raw || "")
    .replace(/\((?:INA|IDN)\)/gi, "")
    .replace(/\u200e|\u200f/g, "")
    .replace(/\s+/g, " ")
    .trim();
  if (!s) return "";
  const parts = s
    .split(",")
    .map((p) => p.trim())
    .filter(Boolean);
  if (parts.length === 2) {
    const [a, b] = parts;
    if (a.toLowerCase() === b.toLowerCase()) s = a;
    else if (a.includes(" ") && b.includes(" ")) s = `${a} & ${b}`;
    else s = `${b} ${a}`;
  }
  return s.replace(/\s+/g, " ").trim();
}

function athleteKey(name) {
  return normalizeAthleteName(name)
    .toLowerCase()
    .replace(/&/g, " ")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

function normalizeDivisionKey(raw) {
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

function extractSubCategory(category) {
  const c = String(category || "").toLowerCase();
  if (/\bpro\b/.test(c)) return "Pro";
  if (/\bopen\b/.test(c)) return "Open";
  if (/\bmixed\b/.test(c)) return "Mixed";
  if (/\bwomen\b/.test(c)) return "Women";
  if (/\bmen\b/.test(c)) return "Men";
  return "";
}

function parsePaste(rawText, meta) {
  const lines = String(rawText || "")
    .replace(/\r\n?/g, "\n")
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
    const time = formatChipTime(secs);
    const dedupe = `${athleteKey(athlete)}|${time}`;
    if (seen.has(dedupe)) return;
    seen.add(dedupe);
    const agClean = agRaw ? agRaw.replace("-", "–") : "";
    const cat = [meta.subCategory, agClean ? `AG ${agClean}` : ""]
      .filter(Boolean)
      .join(" · ");
    out.push({
      division: meta.division,
      athlete,
      time,
      seconds: secs,
      category: cat,
      event: meta.event,
      date: meta.date,
      city: meta.city,
      source: "paste",
    });
  };

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    if (line.includes("\t")) {
      const cells = line
        .split("\t")
        .map((c) => c.trim())
        .filter(Boolean);
      const timeCell = [...cells].reverse().find((c) => timeRe.test(c));
      if (!timeCell) continue;
      const agCell = cells.find((c) => agRe.test(c)) || "";
      const nameCell = cells.find(
        (c) =>
          c !== timeCell &&
          c !== agCell &&
          !/^\d+$/.test(c) &&
          !/^[-–—]$/.test(c) &&
          /[a-zA-Z]{2,}/.test(c),
      );
      if (nameCell) {
        pushRow(
          nameCell,
          timeCell.match(timeRe)[1],
          agCell.match(agRe)?.[1] || "",
        );
      }
      continue;
    }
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
      }
    }
  }
  return out;
}

function diffCandidates(board, candidates) {
  const divisions = board?.divisions || {};
  const out = [];
  for (const raw of candidates) {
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

    const sameBucket = existing
      .filter((r) => extractSubCategory(r.category) === subCat)
      .map((r) => ({ r, s: parseTimeToSeconds(r.time) }))
      .filter((x) => x.s !== null)
      .sort((a, b) => a.s - b.s);
    const currentRecord = sameBucket[0] || null;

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

    if (currentBest && secs >= currentBest.s && raw.source !== "submission")
      continue;

    const isRecord = !currentRecord || secs < currentRecord.s;
    if (!isRecord && !currentBest && raw.source !== "submission") continue;
    let changeType = "new_pb";
    let reason = "New PB for the board";
    if (isRecord) {
      changeType = "new_record";
      reason = currentRecord
        ? `New ${subCat || div.label} record (beats ${currentRecord.r.time} by ${currentRecord.r.athlete})`
        : `First verified ${subCat || div.label} time`;
    } else if (currentBest && secs < currentBest.s) {
      changeType = "faster_pb";
      reason = `Faster PB (was ${currentBest.r.time})`;
    } else if (raw.source === "submission") {
      changeType = "submission";
      reason = currentBest
        ? `Athlete submission (existing board PB: ${currentBest.r.time})`
        : "Athlete submission";
    }

    out.push({
      id: raw.submissionId || `${divKey}:${key}:${formatChipTime(secs)}`,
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
      isRecord,
      reason,
    });
  }
  return out.sort((a, b) => {
    if (a.isRecord !== b.isRecord) return a.isRecord ? -1 : 1;
    return a.seconds - b.seconds;
  });
}

function showStatus(msg) {
  const el = $("rdesk-status");
  if (!el) return;
  el.textContent = msg;
  el.hidden = !msg;
}

function renderList() {
  const listEl = $("rdesk-list");
  const approveBtn = $("rdesk-approve");
  if (!currentBoard) return;

  const meta = {
    division: $("rdesk-division").value,
    subCategory: $("rdesk-subcat").value,
    event: $("rdesk-event").value.trim(),
    date: $("rdesk-date").value.trim(),
    city: $("rdesk-city").value.trim(),
  };
  const pasted = parsePaste($("rdesk-paste").value, meta);
  const pasteChanges = diffCandidates(currentBoard, pasted);
  const subChanges = diffCandidates(currentBoard, pendingSubmissions);
  currentChanges = [...pasteChanges, ...subChanges];

  $("rdesk-parse-summary").textContent = pasted.length
    ? `Parsed ${pasted.length} rows → ${pasteChanges.length} change(s) against the board.`
    : "Paste official results to compare against the board.";

  if (!currentChanges.length) {
    listEl.innerHTML =
      '<p class="rdesk-meta">No new records, faster PBs, or pending athlete submissions right now.</p>';
    approveBtn.disabled = true;
    return;
  }

  listEl.innerHTML = currentChanges
    .map((ch, idx) => {
      const badge = ch.isRecord
        ? '<span class="rdesk-badge rdesk-badge--record">New record</span>'
        : ch.source === "submission"
          ? '<span class="rdesk-badge rdesk-badge--sub">Athlete submission</span>'
          : '<span class="rdesk-badge rdesk-badge--pb">Faster PB</span>';
      const proof = ch.proof_url
        ? ` · <a href="${esc(ch.proof_url)}" target="_blank" rel="noopener">Proof ↗</a>`
        : "";
      const dismissBtn = ch.submissionId
        ? `<button type="button" class="btn btn-light rdesk-dismiss" data-sub-id="${esc(ch.submissionId)}" style="padding:0.35rem 0.65rem;font-size:0.8rem">Dismiss</button>`
        : "";
      return `
        <div class="rdesk-item">
          <input type="checkbox" class="rdesk-check" data-idx="${idx}" checked aria-label="Select ${esc(ch.athlete)}" />
          <div>
            <div>${badge}<strong>${esc(ch.athlete)}</strong> · <strong>${esc(ch.time)}</strong></div>
            <p class="rdesk-reason">${esc(ch.divisionLabel)} · ${esc(ch.category || "—")} · ${esc(ch.event || "Event TBC")} ${esc(ch.date || "")}${proof}</p>
            <p class="rdesk-reason">${esc(ch.reason)}</p>
          </div>
          <div>${dismissBtn}</div>
        </div>`;
    })
    .join("");

  approveBtn.disabled = false;
  listEl.querySelectorAll(".rdesk-dismiss").forEach((btn) => {
    btn.addEventListener("click", async () => {
      const submissionId = btn.getAttribute("data-sub-id");
      const r = await fetch("/api/desk/results/dismiss", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ submissionId }),
      });
      if (r.ok) {
        pendingSubmissions = pendingSubmissions.filter(
          (s) => s.submissionId !== submissionId,
        );
        renderList();
        showStatus("Submission dismissed.");
      }
    });
  });
}

async function loadQueue() {
  const r = await fetch("/api/desk/results/queue", { cache: "no-store" });
  if (!r.ok) {
    $("rdesk-list").innerHTML =
      '<p class="rdesk-meta">Sign in to The Desk to load the results approval queue.</p>';
    return;
  }
  const data = await r.json();
  currentBoard = data.board;
  pendingSubmissions = Array.isArray(data.submissions) ? data.submissions : [];
  $("rdesk-updated").textContent = currentBoard?.updated || "—";
  $("rdesk-updated-input").value = new Date().toISOString().slice(0, 10);
  renderList();
}

[
  "rdesk-division",
  "rdesk-subcat",
  "rdesk-event",
  "rdesk-date",
  "rdesk-city",
  "rdesk-paste",
].forEach((id) => {
  $(id)?.addEventListener("input", renderList);
  $(id)?.addEventListener("change", renderList);
});

$("rdesk-clear")?.addEventListener("click", () => {
  $("rdesk-paste").value = "";
  renderList();
});

$("rdesk-approve")?.addEventListener("click", async () => {
  const checks = Array.from(document.querySelectorAll(".rdesk-check:checked"));
  const selected = checks.map((c) => currentChanges[Number(c.dataset.idx)]);
  if (!selected.length) return;
  const approvedSubmissionIds = selected
    .map((s) => s.submissionId)
    .filter(Boolean);
  const updated = $("rdesk-updated-input").value;
  $("rdesk-approve").disabled = true;

  const r = await fetch("/api/desk/results/approve", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      changes: selected,
      updated,
      approvedSubmissionIds,
    }),
  });
  const body = await r.json().catch(() => ({}));
  if (!r.ok) {
    showStatus(body.error || "Could not update the board.");
    $("rdesk-approve").disabled = false;
    return;
  }

  currentBoard = body.board;
  pendingSubmissions = pendingSubmissions.filter(
    (s) => !approvedSubmissionIds.includes(s.submissionId),
  );
  $("rdesk-updated").textContent = body.updated;
  $("rdesk-paste").value = "";
  renderList();
  showStatus(
    `Approved ${body.applied} change(s) and updated results.json (updated: ${body.updated}).`,
  );
});

loadQueue();
