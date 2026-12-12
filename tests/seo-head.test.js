import { describe, expect, it } from "vitest";
import { injectPageSeoHead, titleCaseSlug } from "../src/seo-head.js";

describe("injectPageSeoHead", () => {
  const shell = `<!doctype html>
<html>
  <head>
    <title id="page-title">Product | PawVigil</title>
    <meta
      name="description"
      content="Generic description."
    />
    <link id="canonical-link" rel="canonical" href="/" />
  </head>
</html>`;

  it("replaces title, description, and canonical link with escaped values", () => {
    const html = injectPageSeoHead(shell, {
      title: 'USB LED Collar Light & "Tag" | PawVigil',
      description: "Bright visibility\n  for night walks.",
      canonicalUrl:
        "https://pawvigil.com/pet-safety-essentials/usb-led-collar-light",
    });

    expect(html).toContain(
      '<title id="page-title">USB LED Collar Light &amp; &quot;Tag&quot; | PawVigil</title>',
    );
    expect(html).toContain(
      '<meta name="description" content="Bright visibility for night walks." />',
    );
    expect(html).toContain(
      '<link id="canonical-link" rel="canonical" href="https://pawvigil.com/pet-safety-essentials/usb-led-collar-light" />',
    );
  });

  it("formats collection slugs cleanly", () => {
    expect(titleCaseSlug("pet-safety-essentials")).toBe(
      "Pet Safety Essentials",
    );
    expect(titleCaseSlug("senior-pet-care")).toBe("Senior Pet Care");
  });
});
