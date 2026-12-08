/**
 * Names of the extra field type codes stored in `extra_fields.type`,
 * as listed in the CRMScript `ExtraFieldsInfo` documentation.
 */
const EXTRA_FIELD_TYPE_NAMES: ReadonlyMap<number, string> = new Map([
  [1, "Integer"],
  [2, "Text (long)"],
  [3, "Date"],
  [4, "DateTime"],
  [5, "Time"],
  [6, "Bool"],
  [7, "TimeSpan"],
  [10, "Text (short)"],
  [16, "Customer relation"],
  [17, "Company relation"],
  [18, "Ticket relation"],
  [19, "User relation"],
  [20, "Extra table relation"],
  [22, "Attachment relation"],
  [23, "Link"],
  [24, "Category relation"],
  [25, "Priority relation"],
  [26, "FAQ relation"],
]);

/**
 * Gives the display name of an extra field type code.
 * @param code - The value of `extra_fields.type`, or `undefined` when it could not be read.
 * @returns The type name, for example `DateTime`, or `Unknown (n)` for a code that is not known.
 */
export function extraFieldTypeName(code: number | undefined): string {
  if (code === undefined) {
    return "Unknown";
  }
  return EXTRA_FIELD_TYPE_NAMES.get(code) ?? `Unknown (${code})`;
}
