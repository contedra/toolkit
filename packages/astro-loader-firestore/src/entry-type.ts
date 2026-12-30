import type { ModelProperty } from "@contedra/core";

const TS_TYPES: Record<ModelProperty["dataType"], string> = {
  string: "string",
  datetime: "Date",
  relatedOne: "string",
  relatedMany: "string[]",
  asset: "string",
};

/**
 * TypeScript source for the `Entry` type that Astro uses for `entry.data`.
 * It mirrors the Zod schema built by `buildSchema` in `@contedra/core`.
 */
export function buildEntryType(
  properties: ModelProperty[],
  bodyField?: string
): string {
  const fields = properties
    .filter((property) => property.propertyName !== bodyField)
    .map((property) => {
      const name = JSON.stringify(property.propertyName);
      const optional = property.require ? "" : "?";
      return `  ${name}${optional}: ${TS_TYPES[property.dataType] ?? "unknown"};`;
    });

  return ["export type Entry = {", ...fields, "};"].join("\n");
}
