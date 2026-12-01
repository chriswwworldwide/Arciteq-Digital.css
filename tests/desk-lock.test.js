import express from "express";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createDeskAuth } from "../server/desk-auth.js";
import {
  classifyDeskPath,
  createDeskLock,
  hashDeskPassword,
  signDeskSession,
  verifyDeskPassword,
  verifyDeskSession,
} from "../server/desk-lock.js";

describe("desk lock helpers", () => {
  it("hashes and verifies passwords", () => {
    const stored = hashDeskPassword("correct horse battery");
    expect(verifyDeskPassword("correct horse battery", stored)).toBe(true);
    expect(verifyDeskPassword("wrong", stored)).toBe(false);
    expect(verifyDeskPassword("x", "garbage")).toBe(false);
  });

  it("signs sessions per site with expiry", () => {
    const token = signDeskSession("roxjaya", "s", 1000);
    expect(verifyDeskSession(token, "roxjaya", "s", 2000)).toBe(true);
    expect(verifyDeskSession(token, "faisalpma", "s", 2000)).toBe(false);
    expect(verifyDeskSession(token, "roxjaya", "other", 2000)).toBe(false);
    expect(verifyDeskSession(`${token}0`, "roxjaya", "s", 2000)).toBe(false);
    expect(verifyDeskSession(token, "roxjaya", "s", 1000 + 31 * 864e5)).toBe(
      false,
    );
  });

  it("classifies Desk paths", () => {
    const pages = new Set(["today", "leads"]);
    expect(classifyDeskPath("/roxjaya/today.html", {}, "roxjaya", pages)).toBe(
      "page",
    );
    expect(classifyDeskPath("/roxjaya/Leads/", {}, "roxjaya", pages)).toBe(
      "page",
    );
    expect(
      classifyDeskPath(
        "/roxjaya/data/desk/settings.json",
        {},
        "roxjaya",
        pages,
      ),
    ).toBe("data");
    expect(
      classifyDeskPath(
        "/roxjaya/planner.html",
        { view: "coach" },
        "roxjaya",
        pages,
      ),
    ).toBe("planner");
    expect(
      classifyDeskPath("/roxjaya/partners.html", {}, "roxjaya", pages),
    ).toBe("");
    for (const alias of [
      "/roxjaya//today.html",
      "/roxjaya/./today.html",
      "/roxjaya/x/../today//",
    ])
      expect(classifyDeskPath(alias, {}, "roxjaya", pages)).toBe("page");
    expect(
      classifyDeskPath("/roxjaya/data//desk/a.json", {}, "roxjaya", pages),
    ).toBe("data");
  });
});

describe("desk lock server", () => {
  const tenants = [
    { tenant_id: "roxjaya", deskLock: true },
    { tenant_id: "faisalpma" },
  ];
  let server;
  let base;
  let sessionTenants;

  beforeAll(async () => {
    const lock = createDeskLock({
      loadTenants: () => tenants,
      rootDir: process.cwd(),
      env: {
        DESK_PASSWORD_HASH_ROXJAYA: hashDeskPassword("correct horse battery"),
        DESK_SESSION_SECRET: "test-secret",
      },
    });
    sessionTenants = lock.sessionTenants;
    const app = express();
    app.use(express.json());
    lock.register(app);
    app.use(lock.gate());
    app.use((req, res) => res.send("ok"));
    await new Promise((resolve) => {
      server = app.listen(0, resolve);
    });
    base = `http://127.0.0.1:${server.address().port}`;
  });
  afterAll(() => server?.close());

  const get = (p, cookie = "") =>
    fetch(base + p, { redirect: "manual", headers: cookie ? { cookie } : {} });
  const login = (password, headers = {}) =>
    fetch(`${base}/roxjaya/desk/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json", ...headers },
      body: JSON.stringify({ password }),
    });

  it("refuses Desk pages, data and coach planner without a session", async () => {
    const page = await get("/roxjaya/today.html");
    expect(page.status).toBe(302);
    expect(page.headers.get("location")).toBe("/roxjaya/");
    expect((await get("/roxjaya/data/desk/settings.json")).status).toBe(404);
    const planner = await get("/roxjaya/planner.html?view=coach");
    expect(planner.headers.get("location")).toBe(
      "/roxjaya/planner.html?view=client",
    );
    expect((await get("/roxjaya/partners.html")).status).toBe(200);
    expect((await get("/faisalpma/today.html")).status).toBe(200);
  });

  it("rejects a wrong password and a cross-site login", async () => {
    expect((await login("nope")).status).toBe(401);
    expect(
      (await login("correct horse battery", { Origin: "https://evil.test" }))
        .status,
    ).toBe(403);
  });

  it("opens the Desk after the right password", async () => {
    const res = await login("correct horse battery");
    expect(res.status).toBe(200);
    const set = res.headers.getSetCookie();
    expect(set[0]).toMatch(/^desk_roxjaya=.+HttpOnly; SameSite=Lax/);
    expect(set[1]).toMatch(/^desk_roxjaya_on=1; Path=\/roxjaya\//);
    const cookie = set.map((c) => c.split(";")[0]).join("; ");
    expect((await get("/roxjaya/today.html", cookie)).status).toBe(200);
    expect(sessionTenants({ headers: { cookie } })).toEqual(["roxjaya"]);
  });

  it("lets a signed-in browser through requireDeskAccess for its own site only", async () => {
    const auth = createDeskAuth({
      dbQuery: async () => ({ rows: [] }),
      adminApiKey: "",
      ensureTables: async () => {},
      loadTenants: () => tenants,
      resolveTenantFromPage: (req) =>
        tenants.find((t) => t.tenant_id === req.site),
      sessionTenants: () => ["roxjaya"],
    });
    const res = { status: () => ({ json: () => null }), set: () => res };
    const ok = await auth({ headers: {}, ip: "1", site: "roxjaya" }, res);
    expect(ok).toMatchObject({
      role: "coach",
      tenant: { tenant_id: "roxjaya" },
    });
    expect(
      await auth({ headers: {}, ip: "1", site: "faisalpma" }, res),
    ).toBeNull();
  });

  it("rate-limits repeated login attempts", async () => {
    let status = 0;
    for (let n = 0; n < 12 && status !== 429; n += 1)
      status = (await login("wrong")).status;
    expect(status).toBe(429);
  });
});
