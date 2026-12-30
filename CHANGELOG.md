# Changelog

All packages share one version number.

## 0.6.0 (unreleased)

Adds support for Astro 7 (and 6), Zod 4 and Firebase Admin 14.

### Breaking changes

- **`@contedra/astro-loader-firestore` requires Astro 6 or 7. Astro 5 is no longer supported.**
  Astro 5 does not call the `createSchema()` API that the loader now uses. To avoid building a site without a schema, the loader stops with an error on Astro 5. Stay on 0.5 until you upgrade Astro.
- **`@contedra/core` uses Zod 4. Zod 3 is no longer supported.**
  `buildSchema()` and `dataTypeToZod()` return Zod 4 schemas. If you compose them with your own schemas, move those to Zod 4 as well.
- **`@contedra/core` and `@contedra/md-importer` use Firebase Admin 14.**
  If your project also depends on `firebase-admin`, upgrade it to 14.
- **Node.js 22 or later is required.**
  Recent releases of some `@firebase/*` packages that Firebase Admin depends on ask for Node.js 24.12 or later. On Node.js 22 your package manager may warn, or fail if it enforces `engines`.

### Fixed

- The loader defines its schema with `createSchema()`. With 0.5.1 forced onto Astro 7, the collection schema was ignored with only a warning.
- `entry.data` stays typed: the loader now generates the TypeScript type from the model definition.

### Upgrading

1. Upgrade Astro following the [Astro upgrade guides](https://docs.astro.build/en/guides/upgrade-to/v7/). Astro 6 and 7 also change Markdown processing and HTML whitespace handling, so check the rendered pages.
2. Upgrade all `@contedra/*` packages to 0.6.0 together.
