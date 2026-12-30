# Contedra Toolkit

Tools for building content-driven sites with contedra-managed content models on Firestore + Astro.

## Packages

| Package | Description |
|---------|-------------|
| [`@contedra/core`](./packages/core) | Core library — Firebase connection, model parsing, and Zod schema generation |
| [`@contedra/astro-loader-firestore`](./packages/astro-loader-firestore) | Astro Content Layer loader for Firestore collections backed by contedra content models |
| [`@contedra/md-importer`](./packages/md-importer) | CLI tool to import Markdown files + images into Firestore |

## Compatibility

| `@contedra/*` | Astro | Zod | Firebase Admin | Node.js |
|---|---|---|---|---|
| 0.6 | 6, 7 | 4 | 14 | 22 or later (see [CHANGELOG](./CHANGELOG.md)) |
| 0.5 | 5 | 3 | 13 | |

## Quick Start

### Astro Loader

```bash
pnpm add @contedra/astro-loader-firestore
```

Define a content collection in your Astro project:

```typescript
// src/content.config.ts
import { defineCollection } from "astro:content";
import { contedraLoader } from "@contedra/astro-loader-firestore";

const blogPosts = defineCollection({
  loader: contedraLoader({
    modelFile: "./models/blog_posts.json",
    firebaseConfig: {
      projectId: "your-project-id",
      credential: "./service-account.json",
    },
  }),
});

export const collections = { blogPosts };
```

#### Options

| Option | Type | Required | Description |
|--------|------|----------|-------------|
| `modelFile` | `string` | Yes | Path to the content model JSON file |
| `firebaseConfig.projectId` | `string` | Yes | Firebase project ID |
| `firebaseConfig.credential` | `string` | No | Path to service account JSON (uses ADC if omitted) |
| `collection` | `string` | No | Firestore collection name (defaults to `modelName`) |
| `bodyField` | `string` | No | Field to map to Astro's `body` (auto-detects `element: "markdown"` fields) |

#### Data Type Mapping

| `dataType` | Zod Schema | Description |
|------------|------------|-------------|
| `string` | `z.string()` | Plain string |
| `datetime` | `z.coerce.date()` | Firestore Timestamp converted to Date |
| `relatedOne` | `z.string()` | Referenced document ID |
| `relatedMany` | `z.array(z.string())` | Array of referenced document IDs |

#### Authentication

**With `credential` option** (local development):

```typescript
firebaseConfig: {
  projectId: "your-project-id",
  credential: "./service-account.json",
}
```

**Without `credential`** (Application Default Credentials):

```typescript
firebaseConfig: {
  projectId: "your-project-id",
}
```

When `credential` is omitted, the loader uses [Application Default Credentials (ADC)](https://cloud.google.com/docs/authentication/application-default-credentials). Set the `GOOGLE_APPLICATION_CREDENTIALS` environment variable or use Workload Identity Federation in CI/CD environments.

### Markdown Importer

```bash
pnpm add @contedra/md-importer
```

#### CLI Usage

```bash
npx @contedra/md-importer \
  --md-dir ./content \
  --model ./models/blog_posts.json \
  --project-id your-project-id \
  --credential ./service-account.json \
  --storage-bucket your-project-id.firebasestorage.app
```

**CLI Options:**

| Option | Required | Description |
|--------|----------|-------------|
| `--md-dir <path>` | Yes | Directory containing `.md` files |
| `--model <path>` | Yes | Path to model definition JSON |
| `--project-id <id>` | Yes | Firebase project ID |
| `--credential <path>` | No | Path to service account JSON (uses ADC if omitted) |
| `--collection <name>` | No | Firestore collection name (defaults to `modelName`) |
| `--storage-bucket <name>` | No* | Firebase Storage bucket name (e.g. `your-project.firebasestorage.app`) |
| `--no-images` | No | Skip image extraction, upload, and URL replacement |
| `--field-mapping <json>` | No | JSON mapping frontmatter keys to model properties |

> \* `--storage-bucket` is required unless `--no-images` is set.

**Example with field mapping:**

```bash
npx @contedra/md-importer \
  --md-dir ./content \
  --model ./models/blog_posts.json \
  --project-id your-project-id \
  --field-mapping '{"article_title":"title","article_date":"publishedAt"}'
```

#### Programmatic API

```typescript
import { mdImporter } from "@contedra/md-importer";

const result = await mdImporter({
  mdDir: "./content",
  modelFile: "./models/blog_posts.json",
  firebaseConfig: {
    projectId: "your-project-id",
    credential: "./service-account.json",
  },
  fieldMapping: {
    article_title: "title",
    article_date: "publishedAt",
  },
});

console.log(`Imported: ${result.imported.length}`);
console.log(`Errors: ${result.errors.length}`);
```

#### Custom Image Resolver

By default, images referenced in markdown are read from the local filesystem relative to the `.md` file and uploaded to Firebase Storage. You can provide a custom resolver:

```typescript
const result = await mdImporter({
  mdDir: "./content",
  modelFile: "./models/blog_posts.json",
  firebaseConfig: { projectId: "your-project-id" },
  resolveImage: async (imagePath, mdFilePath) => {
    // Custom logic — e.g., fetch from a remote URL or CDN
    const response = await fetch(`https://cdn.example.com/${imagePath}`);
    return Buffer.from(await response.arrayBuffer());
  },
});
```

## Model JSON Format

Both the Astro loader and Markdown importer use content model definition JSON files to define the schema of your content:

```json
{
  "id": "blog_posts",
  "modelName": "blog_posts",
  "properties": [
    { "propertyName": "title", "dataType": "string", "require": true },
    { "propertyName": "content", "dataType": "string", "fieldType": { "element": "markdown" } },
    { "propertyName": "publishedAt", "dataType": "datetime" },
    { "propertyName": "category", "dataType": "relatedOne", "relatedModel": "categories" },
    { "propertyName": "tags", "dataType": "relatedMany", "relatedModel": "tags" }
  ]
}
```

**Supported `dataType` values:** `string`, `datetime`, `relatedOne`, `relatedMany`

A property with `"fieldType": { "element": "markdown" }` is automatically detected as the body field for Astro's content rendering.

[Conteditor](https://github.com/CircleAround/conteditor) is a reference Headless CMS that produces content-model JSON files in this format.

## Demo

A demo Astro project is included in the [`demo/`](./demo) directory. It uses the Firestore emulator with sample blog posts and tags. Run `pnpm build`, then `pnpm --filter @contedra/astro-loader-firestore-demo test:ci` to build it against the emulator.

## Development

### Prerequisites

This repo enforces a minimum pnpm version so that the supply-chain age gate
(see below) is always active. The required version is pinned via the
`packageManager` and `engines.pnpm` fields in `package.json`.

```bash
# Use the pinned pnpm version automatically (recommended)
corepack enable

# Verify the active version satisfies the requirement (>= 11.0.0)
pnpm --version
```

With `engineStrict` enabled, `pnpm install` fails if the active pnpm version
does not satisfy `engines.pnpm`.

```bash
# Install dependencies
pnpm install

# Build all packages
pnpm build

# Run tests
pnpm test

# Lint
pnpm lint
```

### Supply chain age gate

To reduce the risk of installing a compromised package right after a malicious
release, `pnpm-workspace.yaml` sets `minimumReleaseAge: 10080` (minutes = 7
days). pnpm will not install any dependency version — including transitive
ones — until it has been public for that long. Most malicious releases are
detected and removed from the registry within hours.

Verify the setting is active:

```bash
pnpm config get minimumReleaseAge   # -> 10080
pnpm config get engineStrict        # -> true
```

#### Temporarily bypassing the gate (security fixes)

When a CVE fix has just been published and you must take it before the age
window elapses, override the gate **per-command** without editing the config
files:

```bash
pnpm add <pkg> --config.minimum-release-age=0
# or for a full install
pnpm install --config.minimum-release-age=0
```

Do not change `pnpm-workspace.yaml` for this. When bypassing, record the
reason (e.g. the CVE number) in the PR and commit message so reviewers know
why a fresh package version was pulled in.

## Versioning

All packages share the same version number. Use the built-in scripts to bump versions:

```bash
# Bump patch version (e.g., 0.1.0 → 0.1.1)
pnpm version:patch

# Bump minor version (e.g., 0.1.0 → 0.2.0)
pnpm version:minor

# Bump major version (e.g., 0.1.0 → 1.0.0)
pnpm version:major
```

## Release

Use the release script to bump all packages, commit, tag, push, and create a GitHub release in one step:

```bash
./scripts/release.sh patch   # 0.1.0 → 0.1.1
./scripts/release.sh minor   # 0.1.1 → 0.2.0
./scripts/release.sh major   # 0.2.0 → 1.0.0
```

This will:
1. Bump the version in all packages by the specified type
2. Commit and tag as `v<new-version>`
3. Push to `main` with tags
4. Create a GitHub release with auto-generated notes

Pushing the tag triggers the [publish workflow](./.github/workflows/publish.yml), which builds and publishes all packages to npm.

## Publishing

Packages are published to npm under the `@contedra` scope via GitHub Actions. Pushing a version tag (e.g., `v0.1.1`) triggers the [publish workflow](./.github/workflows/publish.yml), which builds and publishes all packages.

**Requirements:** Each package must have a trusted publisher configured on npmjs.com (GitHub Actions, repository `contedra/toolkit`, workflow `publish.yml`, with `npm publish` allowed). The workflow authenticates through OIDC (`id-token: write`), so no npm token secret is needed.

## License

MIT
