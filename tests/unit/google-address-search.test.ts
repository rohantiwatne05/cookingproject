import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { GoogleAddressSearch } from "@/components/portals/google-address-search";

describe("Google address search", () => {
  it("keeps manual entry available when the browser key is missing", () => {
    const html = renderToStaticMarkup(
      createElement(GoogleAddressSearch, { browserKey: "" }),
    );
    expect(html).toContain("You can enter your address below");
    expect(html).not.toContain("<button");
  });

  it("opens search without submitting the address form", () => {
    const html = renderToStaticMarkup(
      createElement(GoogleAddressSearch, { browserKey: "test-key" }),
    );
    expect(html).toContain('type="button"');
    expect(html).toContain("Search Google Maps");
    expect(html).not.toContain("test-key");
  });
});
