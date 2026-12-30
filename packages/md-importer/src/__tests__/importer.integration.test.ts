import { describe, it, expect, beforeAll, afterAll } from "vitest";
import path from "node:path";
import { writeFile, mkdir, rm } from "node:fs/promises";
import { initFirestore } from "@contedra/core";
import { getStorage } from "firebase-admin/storage";
import { getApps } from "firebase-admin/app";
import { mdImporter } from "../importer.js";

const FIXTURES = path.join(import.meta.dirname, "fixtures");
const PROJECT_ID = "demo-md-importer";
const STORAGE_BUCKET = `${PROJECT_ID}.firebasestorage.app`;

/**
 * Integration tests require the Firestore and Storage emulators.
 * Run them through `firebase emulators:exec --only firestore,storage`, which
 * sets FIRESTORE_EMULATOR_HOST and FIREBASE_STORAGE_EMULATOR_HOST.
 */
describe("mdImporter integration", () => {
  let tmpDir: string;

  beforeAll(async () => {
    // Without these, the Admin SDK would send requests to the real services.
    const missing = [
      "FIRESTORE_EMULATOR_HOST",
      "FIREBASE_STORAGE_EMULATOR_HOST",
    ].filter((name) => !process.env[name]);
    if (missing.length > 0) {
      throw new Error(
        `Refusing to run integration tests without emulators: set ${missing.join(" and ")}.`
      );
    }

    // Create a temp directory with md files and images
    tmpDir = path.join(import.meta.dirname, "fixtures", "_tmp_integration");
    await mkdir(tmpDir, { recursive: true });
    await mkdir(path.join(tmpDir, "images"), { recursive: true });

    await writeFile(
      path.join(tmpDir, "hello-world.md"),
      `---
title: Hello World
publishedAt: 2024-01-15
tags:
  - tag-1
---

First post content.

![hero](./images/hero.png)
`
    );

    await writeFile(
      path.join(tmpDir, "second-post.md"),
      `---
title: Second Post
publishedAt: 2024-02-01
---

Second post body.
`
    );

    // Write a fake image
    await writeFile(
      path.join(tmpDir, "images", "hero.png"),
      Buffer.from("fake-png-bytes")
    );
  });

  afterAll(async () => {
    if (tmpDir) {
      await rm(tmpDir, { recursive: true, force: true });
    }
  });

  it("imports markdown files into Firestore", async () => {
    const result = await mdImporter({
      mdDir: tmpDir,
      modelFile: path.join(FIXTURES, "blog_posts.json"),
      firebaseConfig: { projectId: PROJECT_ID, storageBucket: STORAGE_BUCKET },
    });

    expect(result.errors).toEqual([]);
    expect(result.imported).toHaveLength(2);
    expect(result.imported.map((d) => d.docId).sort()).toEqual([
      "hello-world",
      "second-post",
    ]);

    // Verify documents in Firestore
    const firestore = initFirestore({ projectId: PROJECT_ID });

    const helloDoc = await firestore
      .collection("blog_posts")
      .doc("hello-world")
      .get();
    expect(helloDoc.exists).toBe(true);

    const helloData = helloDoc.data()!;
    expect(helloData["title"]).toBe("Hello World");
    expect(helloData["tags"]).toEqual(["tag-1"]);

    // Verify the body field (content) contains the asset:// replacement
    const content = helloData["content"] as string;
    expect(content).toContain("First post content.");
    expect(content).toContain("asset://blog_posts/hello-world/hero.png");
    expect(content).not.toContain("./images/hero.png");

    // Verify image was uploaded to Storage
    const appName = `contedra-${PROJECT_ID}`;
    const app = getApps().find((a) => a.name === appName)!;
    const bucket = getStorage(app).bucket();
    const [exists] = await bucket
      .file("assets/blog_posts/hello-world/hero.png")
      .exists();
    expect(exists).toBe(true);

    // Verify second post
    const secondDoc = await firestore
      .collection("blog_posts")
      .doc("second-post")
      .get();
    expect(secondDoc.exists).toBe(true);
    expect(secondDoc.data()!["title"]).toBe("Second Post");
  });

  it("uses custom collection name", async () => {
    const result = await mdImporter({
      mdDir: tmpDir,
      modelFile: path.join(FIXTURES, "blog_posts.json"),
      firebaseConfig: { projectId: PROJECT_ID, storageBucket: STORAGE_BUCKET },
      collection: "custom_collection",
    });

    expect(result.errors).toEqual([]);

    const firestore = initFirestore({ projectId: PROJECT_ID });
    const doc = await firestore
      .collection("custom_collection")
      .doc("hello-world")
      .get();
    expect(doc.exists).toBe(true);
  });

  it("applies field mapping", async () => {
    // Create a temp file with different field names
    const mappedDir = path.join(tmpDir, "_mapped");
    await mkdir(mappedDir, { recursive: true });
    await writeFile(
      path.join(mappedDir, "mapped-post.md"),
      `---
headline: Mapped Title
pubDate: 2024-03-01
---

Mapped content.
`
    );

    const result = await mdImporter({
      mdDir: mappedDir,
      modelFile: path.join(FIXTURES, "blog_posts.json"),
      firebaseConfig: { projectId: PROJECT_ID, storageBucket: STORAGE_BUCKET },
      collection: "mapped_posts",
      fieldMapping: {
        headline: "title",
        pubDate: "publishedAt",
      },
    });

    expect(result.errors).toEqual([]);
    expect(result.imported).toHaveLength(1);

    const firestore = initFirestore({ projectId: PROJECT_ID });
    const doc = await firestore
      .collection("mapped_posts")
      .doc("mapped-post")
      .get();
    expect(doc.exists).toBe(true);
    expect(doc.data()!["title"]).toBe("Mapped Title");

    await rm(mappedDir, { recursive: true, force: true });
  });

  it("uses custom resolveImage callback", async () => {
    const customDir = path.join(tmpDir, "_custom_resolve");
    await mkdir(customDir, { recursive: true });
    await writeFile(
      path.join(customDir, "custom.md"),
      `---
title: Custom Resolve
---

![photo](special/photo.png)
`
    );

    const customImageData = Buffer.from("custom-resolved-image");

    const result = await mdImporter({
      mdDir: customDir,
      modelFile: path.join(FIXTURES, "blog_posts.json"),
      firebaseConfig: { projectId: PROJECT_ID, storageBucket: STORAGE_BUCKET },
      collection: "custom_resolve_posts",
      resolveImage: async (_imagePath, _mdFilePath) => {
        return customImageData;
      },
    });

    expect(result.errors).toEqual([]);
    expect(result.imported).toHaveLength(1);

    const firestore = initFirestore({ projectId: PROJECT_ID });
    const doc = await firestore
      .collection("custom_resolve_posts")
      .doc("custom")
      .get();
    const content = doc.data()!["content"] as string;
    expect(content).toContain("asset://blog_posts/custom/photo.png");

    await rm(customDir, { recursive: true, force: true });
  });

  it("resolves absolute image paths with imageBaseDir", async () => {
    // Create content dir with md referencing absolute image path
    const absDir = path.join(tmpDir, "_abs_images");
    await mkdir(absDir, { recursive: true });
    await writeFile(
      path.join(absDir, "abs-post.md"),
      `---
title: Absolute Image Post
---

![banner](/images/test.png)
`
    );

    // Create a public directory with the image
    const imageBaseDir = path.join(tmpDir, "_public");
    await mkdir(path.join(imageBaseDir, "images"), { recursive: true });
    await writeFile(
      path.join(imageBaseDir, "images", "test.png"),
      Buffer.from("fake-absolute-image-bytes")
    );

    const result = await mdImporter({
      mdDir: absDir,
      modelFile: path.join(FIXTURES, "blog_posts.json"),
      firebaseConfig: { projectId: PROJECT_ID, storageBucket: STORAGE_BUCKET },
      collection: "abs_image_posts",
      imageBaseDir,
    });

    expect(result.errors).toEqual([]);
    expect(result.imported).toHaveLength(1);

    // Verify the body has asset:// URI replacement
    const firestore = initFirestore({ projectId: PROJECT_ID });
    const doc = await firestore
      .collection("abs_image_posts")
      .doc("abs-post")
      .get();
    expect(doc.exists).toBe(true);

    const content = doc.data()!["content"] as string;
    expect(content).toContain("asset://blog_posts/abs-post/test.png");
    expect(content).not.toContain("/images/test.png");

    // Verify image was uploaded to Storage
    const appName = `contedra-${PROJECT_ID}`;
    const app = getApps().find((a) => a.name === appName)!;
    const bucket = getStorage(app).bucket();
    const [exists] = await bucket
      .file("assets/blog_posts/abs-post/test.png")
      .exists();
    expect(exists).toBe(true);

    await rm(absDir, { recursive: true, force: true });
    await rm(imageBaseDir, { recursive: true, force: true });
  });

  it("converts frontmatter image paths to asset:// URIs", async () => {
    const fmDir = path.join(tmpDir, "_frontmatter_images");
    await mkdir(fmDir, { recursive: true });
    await mkdir(path.join(fmDir, "images"), { recursive: true });
    await writeFile(
      path.join(fmDir, "thumb-post.md"),
      `---
title: Thumbnail Post
thumbnail: ./images/thumb.png
publishedAt: 2024-04-01
---

Post with a thumbnail in frontmatter.
`
    );
    await writeFile(
      path.join(fmDir, "images", "thumb.png"),
      Buffer.from("fake-thumbnail-bytes")
    );

    const result = await mdImporter({
      mdDir: fmDir,
      modelFile: path.join(FIXTURES, "blog_posts_with_thumbnail.json"),
      firebaseConfig: { projectId: PROJECT_ID, storageBucket: STORAGE_BUCKET },
      collection: "fm_image_posts",
      imageFields: ["thumbnail"],
    });

    expect(result.errors).toEqual([]);
    expect(result.imported).toHaveLength(1);

    // Verify frontmatter image was replaced with asset:// URI
    const firestore = initFirestore({ projectId: PROJECT_ID });
    const doc = await firestore
      .collection("fm_image_posts")
      .doc("thumb-post")
      .get();
    expect(doc.exists).toBe(true);
    expect(doc.data()!["thumbnail"]).toBe(
      "asset://blog_posts_thumb/thumb-post/thumb.png"
    );

    // Verify image was uploaded to Storage
    const appName = `contedra-${PROJECT_ID}`;
    const app = getApps().find((a) => a.name === appName)!;
    const bucket = getStorage(app).bucket();
    const [exists] = await bucket
      .file("assets/blog_posts_thumb/thumb-post/thumb.png")
      .exists();
    expect(exists).toBe(true);

    await rm(fmDir, { recursive: true, force: true });
  });

  it("does not convert frontmatter images when imageFields is not set", async () => {
    const fmDir = path.join(tmpDir, "_fm_no_fields");
    await mkdir(fmDir, { recursive: true });
    await mkdir(path.join(fmDir, "images"), { recursive: true });
    await writeFile(
      path.join(fmDir, "no-field-post.md"),
      `---
title: No Fields Post
thumbnail: ./images/thumb.png
---

Body text.
`
    );
    await writeFile(
      path.join(fmDir, "images", "thumb.png"),
      Buffer.from("fake-bytes")
    );

    const result = await mdImporter({
      mdDir: fmDir,
      modelFile: path.join(FIXTURES, "blog_posts_with_thumbnail.json"),
      firebaseConfig: { projectId: PROJECT_ID, storageBucket: STORAGE_BUCKET },
      collection: "fm_no_field_posts",
    });

    expect(result.errors).toEqual([]);

    // Verify frontmatter image path was NOT converted (no imageFields specified)
    const firestore = initFirestore({ projectId: PROJECT_ID });
    const doc = await firestore
      .collection("fm_no_field_posts")
      .doc("no-field-post")
      .get();
    expect(doc.data()!["thumbnail"]).toBe("./images/thumb.png");

    await rm(fmDir, { recursive: true, force: true });
  });

  it("auto-recognizes asset dataType fields without imageFields", async () => {
    const assetDir = path.join(tmpDir, "_asset_auto");
    await mkdir(assetDir, { recursive: true });
    await mkdir(path.join(assetDir, "images"), { recursive: true });
    await writeFile(
      path.join(assetDir, "asset-post.md"),
      `---
title: Asset DataType Post
cover: ./images/cover.png
thumbnail: ./images/thumb.png
publishedAt: 2024-05-01
---

Body with embedded image: ![inline](./images/inline.png)
`
    );
    await writeFile(
      path.join(assetDir, "images", "cover.png"),
      Buffer.from("fake-cover-bytes")
    );
    await writeFile(
      path.join(assetDir, "images", "thumb.png"),
      Buffer.from("fake-thumb-bytes")
    );
    await writeFile(
      path.join(assetDir, "images", "inline.png"),
      Buffer.from("fake-inline-bytes")
    );

    // Note: imageFields is NOT passed; asset dataType should auto-trigger upload.
    const result = await mdImporter({
      mdDir: assetDir,
      modelFile: path.join(FIXTURES, "blog_posts_with_asset.json"),
      firebaseConfig: { projectId: PROJECT_ID, storageBucket: STORAGE_BUCKET },
      collection: "asset_auto_posts",
    });

    expect(result.errors).toEqual([]);
    expect(result.imported).toHaveLength(1);

    const firestore = initFirestore({ projectId: PROJECT_ID });
    const doc = await firestore
      .collection("asset_auto_posts")
      .doc("asset-post")
      .get();
    expect(doc.exists).toBe(true);

    const data = doc.data()!;
    expect(data["cover"]).toBe(
      "asset://blog_posts_asset/asset-post/cover.png"
    );
    expect(data["thumbnail"]).toBe(
      "asset://blog_posts_asset/asset-post/thumb.png"
    );
    expect(data["title"]).toBe("Asset DataType Post");

    // Body inline image is still processed by markdown extraction.
    const content = data["content"] as string;
    expect(content).toContain(
      "asset://blog_posts_asset/asset-post/inline.png"
    );

    // Verify physical uploads in Storage.
    const appName = `contedra-${PROJECT_ID}`;
    const app = getApps().find((a) => a.name === appName)!;
    const bucket = getStorage(app).bucket();
    for (const fileName of ["cover.png", "thumb.png", "inline.png"]) {
      const [exists] = await bucket
        .file(`assets/blog_posts_asset/asset-post/${fileName}`)
        .exists();
      expect(exists, `${fileName} should be uploaded`).toBe(true);
    }

    await rm(assetDir, { recursive: true, force: true });
  });

  it("skips asset:// URIs already present in frontmatter (idempotent re-import)", async () => {
    const assetDir = path.join(tmpDir, "_asset_already_uri");
    await mkdir(assetDir, { recursive: true });
    await writeFile(
      path.join(assetDir, "already-uri.md"),
      `---
title: Already URI
cover: asset://existing/already-uri/cover.png
publishedAt: 2024-05-02
---

Body.
`
    );

    const result = await mdImporter({
      mdDir: assetDir,
      modelFile: path.join(FIXTURES, "blog_posts_with_asset.json"),
      firebaseConfig: { projectId: PROJECT_ID, storageBucket: STORAGE_BUCKET },
      collection: "asset_already_uri",
    });

    expect(result.errors).toEqual([]);
    expect(result.imported).toHaveLength(1);

    const firestore = initFirestore({ projectId: PROJECT_ID });
    const doc = await firestore
      .collection("asset_already_uri")
      .doc("already-uri")
      .get();
    // Pre-existing asset:// URI is preserved verbatim.
    expect(doc.data()!["cover"]).toBe(
      "asset://existing/already-uri/cover.png"
    );

    await rm(assetDir, { recursive: true, force: true });
  });
});
