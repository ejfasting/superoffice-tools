import type { ApiParameter } from "@ejfasting/webapi-spec";
import { indentJson } from "./jsonText";

/** The fewest and most rows the body editor shows before it scrolls. */
const MIN_BODY_ROWS = 6;
const MAX_BODY_ROWS = 24;

/**
 * Pretty-prints JSON for the body editor without changing any value. Invalid JSON is left as
 * typed, since sending reports it.
 * @param text - The body as typed.
 * @returns The formatted JSON, or the text unchanged.
 */
export function formatJson(text: string): string {
  try {
    JSON.parse(text);
  } catch {
    return text;
  }
  return indentJson(text);
}

/**
 * Describes a parameter's type for its label, for example `integer (int32)` or `array of string`.
 * @param parameter - The parameter.
 * @returns The description.
 */
export function parameterType(parameter: ApiParameter): string {
  if (parameter.type === "array") {
    return `array of ${parameter.itemType ?? "values"}`;
  }
  return parameter.format === undefined
    ? parameter.type
    : `${parameter.type} (${parameter.format})`;
}

/**
 * Gives the body editor a height that fits its text, within limits.
 * @param text - The body as typed.
 * @returns The number of rows to show.
 */
export function bodyEditorRows(text: string): number {
  return Math.min(MAX_BODY_ROWS, Math.max(MIN_BODY_ROWS, text.split("\n").length + 1));
}
