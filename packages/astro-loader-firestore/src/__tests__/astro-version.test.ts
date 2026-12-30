import { describe, it, expect } from "vitest";
import { assertSupportedAstro } from "../astro-version.js";

describe("assertSupportedAstro", () => {
  it("rejects Astro 5, which would silently drop the schema", () => {
    expect(() => assertSupportedAstro("5.18.0")).toThrow("requires Astro 6 or later");
  });

  it("accepts Astro 6 and 7", () => {
    expect(() => assertSupportedAstro("6.0.0")).not.toThrow();
    expect(() => assertSupportedAstro("7.5.2")).not.toThrow();
  });

  it("reads the installed Astro version by default", () => {
    expect(() => assertSupportedAstro()).not.toThrow();
  });
});
