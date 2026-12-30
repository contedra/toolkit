import { createRequire } from "node:module";

/**
 * Astro 5 and older never call `createSchema()`, so the collection would be
 * built without any schema and without an error. Fail loudly instead.
 */
export function assertSupportedAstro(version: string = installedAstroVersion()): void {
  if (Number.parseInt(version, 10) < 6) {
    throw new Error(
      `@contedra/astro-loader-firestore requires Astro 6 or later, but found Astro ${version}. ` +
        "Upgrade to Astro 6 or later, or stay on @contedra/astro-loader-firestore 0.5.x."
    );
  }
}

function installedAstroVersion(): string {
  return createRequire(import.meta.url)("astro/package.json").version;
}
