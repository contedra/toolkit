import { describe, it, expect } from "vitest";
import { buildEntryType } from "../entry-type.js";

describe("buildEntryType", () => {
  it("maps every dataType, marks optional fields and skips the body field", () => {
    const source = buildEntryType(
      [
        { propertyName: "title", dataType: "string", fieldType: { element: "input" }, require: true },
        { propertyName: "publishedAt", dataType: "datetime" },
        { propertyName: "category", dataType: "relatedOne", relatedModel: "categories" },
        { propertyName: "tags", dataType: "relatedMany", relatedModel: "tags" },
        { propertyName: "cover-image", dataType: "asset", mediaType: "image" },
        { propertyName: "content", dataType: "string", fieldType: { element: "markdown" } },
      ],
      "content"
    );

    expect(source).toBe(
      [
        "export type Entry = {",
        '  "title": string;',
        '  "publishedAt"?: Date;',
        '  "category"?: string;',
        '  "tags"?: string[];',
        '  "cover-image"?: string;',
        "};",
      ].join("\n")
    );
  });
});
