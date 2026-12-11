// server/results-desk.js
// Desk-locked endpoints for Dina's paste-and-approve results tool:
//   GET  /api/desk/results/queue   — returns current results.json + pending athlete submissions
//   POST /api/desk/results/approve — merges approved changes into results.json & updates `updated`
//   POST /api/desk/results/dismiss — dismisses a pending athlete submission

import express from "express";
import fs from "node:fs";
import path from "node:path";
import { dbQuery } from "../db.js";
import {
  ROOT_DIR,
  safeReadJsonFile,
  safeWriteJsonFile,
} from "./data-files.js";
import { applyBoardChanges, parseTimeToSeconds } from "../src/results-desk.js";

function resultsPathsFor(tenant) {
  const site = String(tenant?.tenant_id || "").trim();
  if (!/^[a-z0-9-]+$/.test(site)) return null;
  const resultsPath = path.join(ROOT_DIR, site, "data", "results.json");
  if (!fs.existsSync(resultsPath)) return null;
  const handledPath = path.join(
    ROOT_DIR,
    site,
    "data",
    "desk",
    "results-handled.json",
  );
  return { site, resultsPath, handledPath };
}

function readHandledIds(handledPath) {
  const data = safeReadJsonFile(handledPath, { ids: [] });
  return new Set(Array.isArray(data?.ids) ? data.ids.map(String) : []);
}

function writeHandledIds(handledPath, idSet) {
  fs.mkdirSync(path.dirname(handledPath), { recursive: true });
  safeWriteJsonFile(handledPath, { ids: [...idSet] });
}

export function createResultsDeskRouter({ requireDeskAccess }) {
  const router = express.Router();

  router.get("/api/desk/results/queue", async (req, res) => {
    const auth = await requireDeskAccess(req, res);
    if (!auth) return;
    res.setHeader("Cache-Control", "no-store, private");

    const paths = resultsPathsFor(auth.tenant);
    if (!paths)
      return res.status(404).json({ error: "No results board for this site" });

    const board = safeReadJsonFile(paths.resultsPath, {
      updated: "",
      divisions: {},
    });
    const handled = readHandledIds(paths.handledPath);

    let submissions = [];
    try {
      const rows = await dbQuery(
        "SELECT id, email, payload, created_at FROM submissions WHERE tenant_id = $1 AND kind = 'race_result' ORDER BY created_at DESC LIMIT 200",
        [paths.site],
      );
      submissions = (rows?.rows || [])
        .filter((r) => !handled.has(String(r.id)))
        .map((r) => {
          const p = r.payload || {};
          return {
            submissionId: String(r.id),
            submittedAt: r.created_at,
            email: r.email || "",
            athlete: String(p.athlete || "").trim(),
            division: String(p.division || "").trim(),
            category: String(p.category || "").trim(),
            time: String(p.time || "").trim(),
            event: String(p.event || "").trim(),
            date: String(p.date || "").trim(),
            city: String(p.city || "").trim(),
            proof_url: String(p.proof_url || "").trim(),
            source: "submission",
          };
        })
        .filter((s) => s.athlete && parseTimeToSeconds(s.time) !== null);
    } catch {
      // Degrade gracefully when no database is configured (e.g. local preview)
      submissions = [];
    }

    return res.json({ board, submissions });
  });

  router.post("/api/desk/results/approve", async (req, res) => {
    const auth = await requireDeskAccess(req, res);
    if (!auth) return;
    res.setHeader("Cache-Control", "no-store, private");

    const paths = resultsPathsFor(auth.tenant);
    if (!paths)
      return res.status(404).json({ error: "No results board for this site" });

    const changes = Array.isArray(req.body?.changes) ? req.body.changes : [];
    const updated = String(req.body?.updated || "").trim();
    const submissionIds = Array.isArray(req.body?.approvedSubmissionIds)
      ? req.body.approvedSubmissionIds.map(String)
      : [];

    if (!changes.length) {
      return res.status(400).json({ error: "No changes selected to approve" });
    }

    const current = safeReadJsonFile(paths.resultsPath, null);
    if (!current || !current.divisions) {
      return res.status(500).json({ error: "Could not read results.json" });
    }

    const next = applyBoardChanges(current, changes, updated);
    safeWriteJsonFile(paths.resultsPath, next);

    if (submissionIds.length) {
      const handled = readHandledIds(paths.handledPath);
      for (const id of submissionIds) handled.add(id);
      writeHandledIds(paths.handledPath, handled);
    }

    return res.json({
      ok: true,
      applied: changes.length,
      updated: next.updated,
      board: next,
    });
  });

  router.post("/api/desk/results/dismiss", async (req, res) => {
    const auth = await requireDeskAccess(req, res);
    if (!auth) return;
    res.setHeader("Cache-Control", "no-store, private");

    const paths = resultsPathsFor(auth.tenant);
    if (!paths)
      return res.status(404).json({ error: "No results board for this site" });

    const id = String(req.body?.submissionId || "").trim();
    if (!id) return res.status(400).json({ error: "submissionId required" });

    const handled = readHandledIds(paths.handledPath);
    handled.add(id);
    writeHandledIds(paths.handledPath, handled);
    return res.json({ ok: true });
  });

  return router;
}
