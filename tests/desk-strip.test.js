import { describe, it, expect } from "vitest";
import fs from "node:fs";
import path from "node:path";
import { stripDeskToolbarMarkup } from "../server/desk-strip.js";

describe("desk-strip", () => {
  it("strips the hidden Desk toolbar markup while preserving public nav and content", () => {
    const indexHtml = fs.readFileSync(
      path.join(process.cwd(), "roxjaya", "index.html"),
      "utf8",
    );
    expect(indexHtml).toContain("data-coach-view");
    expect(indexHtml).toContain("Your coaching tools");

    const stripped = stripDeskToolbarMarkup(indexHtml);
    expect(stripped).not.toContain("data-coach-view");
    expect(stripped).not.toContain("Your coaching tools");
    expect(stripped).not.toContain("Preview public site");
    expect(stripped).toContain('class="nav"');
    expect(stripped).toContain("Roxjaya Warriors");
    expect(stripped).toContain("coach-view.js");
  });
});
