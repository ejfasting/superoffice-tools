import { indentJson } from "./jsonText";
import type { JsonValue } from "@ejfasting/webapi-spec";

/** The largest body, in bytes, that a request tab shows. Larger bodies open in an editor instead. */
export const MAX_DISPLAY_BYTES = 1024 * 1024;

/** A response as the request tab shows it. */
export interface ApiResponse {
  readonly status: number;
  readonly statusText: string;
  readonly durationMs: number;
  /** Size of the full body in bytes. */
  readonly sizeBytes: number;
  readonly headers: readonly (readonly [string, string])[];
  readonly contentType: string;
  /** The body, cut to {@link MAX_DISPLAY_BYTES} when `truncated` is set. */
  readonly body: string;
  readonly truncated: boolean;
}

/** How a response body is shown. */
export type DisplayBody =
  | { readonly kind: "empty" }
  | { readonly kind: "json"; readonly value: JsonValue; readonly pretty: string }
  | { readonly kind: "text"; readonly text: string };

/** Broad category of an HTTP status, for colouring. */
export type StatusCategory = "success" | "redirect" | "clientError" | "serverError" | "other";

/**
 * Formats a byte count, for example `512 B`, `1.5 KB` or `2.3 MB`.
 * @param bytes - The number of bytes.
 * @returns The formatted size.
 */
export function formatBytes(bytes: number): string {
  if (bytes < 1024) {
    return `${bytes} B`;
  }
  if (bytes < 1024 * 1024) {
    return `${trimNumber(bytes / 1024)} KB`;
  }
  return `${trimNumber(bytes / (1024 * 1024))} MB`;
}

/**
 * Formats a duration, for example `120 ms` or `1.25 s`.
 * @param ms - The duration in milliseconds.
 * @returns The formatted duration.
 */
export function formatDuration(ms: number): string {
  return ms < 1000 ? `${Math.round(ms)} ms` : `${trimNumber(ms / 1000, 2)} s`;
}

/**
 * Gives the category of an HTTP status code.
 * @param status - The status code.
 * @returns The category.
 */
export function statusCategory(status: number): StatusCategory {
  if (status >= 200 && status < 300) {
    return "success";
  }
  if (status >= 300 && status < 400) {
    return "redirect";
  }
  if (status >= 400 && status < 500) {
    return "clientError";
  }
  return status >= 500 && status < 600 ? "serverError" : "other";
}

/**
 * Decides how to show a body: JSON is parsed for the tree view and indented, unchanged, for the raw
 * view; anything else, including a truncated or invalid JSON body, is shown as text.
 * @param body - The body text.
 * @param contentType - The `Content-Type` header.
 * @param truncated - Whether the body was cut, in which case it cannot be parsed.
 * @returns How to show the body.
 */
export function displayBody(body: string, contentType: string, truncated: boolean): DisplayBody {
  if (body.trim() === "") {
    return { kind: "empty" };
  }
  if (truncated || !isJsonContentType(contentType, body)) {
    return { kind: "text", text: body };
  }
  try {
    // Safe: JSON.parse only ever returns JSON values.
    const value = JSON.parse(body) as JsonValue;
    // Indent the received text rather than re-serializing `value`, which would round large numbers.
    return { kind: "json", value, pretty: indentJson(body) };
  } catch {
    return { kind: "text", text: body };
  }
}

/**
 * Gives a response body as text to copy or open in an editor: pretty-printed when it is JSON.
 * @param body - The full body.
 * @param contentType - The `Content-Type` header.
 * @returns The text, and the editor language to show it in.
 */
export function responseText(
  body: string,
  contentType: string,
): { readonly text: string; readonly language: "json" | "plaintext" } {
  const display = displayBody(body, contentType, false);
  return display.kind === "json"
    ? { text: display.pretty, language: "json" }
    : { text: body, language: "plaintext" };
}

/**
 * Cuts text to at most a number of UTF-8 bytes, without splitting a character.
 * @param text - The text.
 * @param maxBytes - The most bytes to keep.
 * @returns The text, its full size in bytes, and whether it was cut.
 */
export function truncateUtf8(
  text: string,
  maxBytes: number,
): { readonly text: string; readonly sizeBytes: number; readonly truncated: boolean } {
  const bytes = new TextEncoder().encode(text);
  if (bytes.length <= maxBytes) {
    return { text, sizeBytes: bytes.length, truncated: false };
  }
  // `fatal: false` drops a character cut in half at the end instead of throwing.
  const cut = new TextDecoder("utf-8", { fatal: false }).decode(bytes.slice(0, maxBytes));
  return { text: cut.replace(/�$/, ""), sizeBytes: bytes.length, truncated: true };
}

/**
 * Gives a short preview of a JSON value for a collapsed tree node, for example `{3}`, `[10]` or `"text"`.
 * @param value - The value.
 * @returns The preview.
 */
export function jsonPreview(value: JsonValue): string {
  if (Array.isArray(value)) {
    return `[${value.length}]`;
  }
  if (value !== null && typeof value === "object") {
    return `{${Object.keys(value).length}}`;
  }
  return JSON.stringify(value);
}

/**
 * Lists the children of a JSON array or object, for the tree view.
 * @param value - The value.
 * @returns `[key, child]` pairs (array indexes as strings), or an empty list for other values.
 */
export function jsonChildren(value: JsonValue): (readonly [string, JsonValue])[] {
  if (Array.isArray(value)) {
    return value.map((child: JsonValue, index) => [String(index), child] as const);
  }
  if (value !== null && typeof value === "object") {
    return Object.entries(value);
  }
  return [];
}

/**
 * Decides whether the request tab should bring the response into view: only when a request that
 * was sending has ended, with a response or an error.
 * @param previous - The kind of outcome the tab showed before, or `undefined` before the first.
 * @param next - The kind of outcome that just arrived, or `undefined` when there is none.
 * @returns `true` when the outcome went from sending to a result.
 */
export function revealsResponse(
  previous: { readonly kind: string } | undefined,
  next: { readonly kind: string } | undefined,
): boolean {
  return previous?.kind === "sending" && next !== undefined && next.kind !== "sending";
}

function isJsonContentType(contentType: string, body: string): boolean {
  if (/[/+]json\b/i.test(contentType)) {
    return true;
  }
  // Some endpoints answer JSON without a JSON content type.
  return contentType === "" && /^\s*[[{]/.test(body);
}

function trimNumber(value: number, digits = 1): string {
  return String(Number(value.toFixed(digits)));
}
