/**
 * Decodes SuperOffice encoded values, the `[MARKER:value]` strings that archive providers return
 * in `displayValue` (for example `[I:4]` or `[DT:12/31/2013 23:59:59.0000000]`).
 * This is a TypeScript counterpart to the parsing and display parts of NetServer's `CultureDataFormatter`.
 * Values without a marker are plain strings.
 * @see https://docs.superoffice.com/en/api/localization/culture/culturedataformatter
 */

/** A date without a time of day or time zone. `month` is 1-based. */
export interface CalendarDate {
  readonly year: number;
  readonly month: number;
  readonly day: number;
}

/** A time of day without a date or time zone. `seconds` may have a fraction. */
export interface TimeOfDay {
  readonly hours: number;
  readonly minutes: number;
  readonly seconds: number;
}

/** A decoded value. Plain strings, unknown markers and malformed values decode to `string`. */
export type EncodedValue =
  | { readonly kind: "int"; readonly value: number }
  | { readonly kind: "float"; readonly value: number }
  | { readonly kind: "money"; readonly value: number }
  | { readonly kind: "date"; readonly date: CalendarDate }
  | { readonly kind: "dateTime"; readonly date: CalendarDate; readonly time: TimeOfDay }
  | { readonly kind: "time"; readonly time: TimeOfDay }
  | { readonly kind: "timeSpan"; readonly seconds: number }
  | { readonly kind: "intArray"; readonly values: readonly number[] }
  | { readonly kind: "binary"; readonly data: string }
  | { readonly kind: "string"; readonly value: string };

const ENCODED_PATTERN = /^\[([A-Z]{1,2}):(.*)\]$/s;
const INT_PATTERN = /^[+-]?\d+$/;
const NUMBER_PATTERN = /^[+-]?(\d+\.?\d*|\.\d+)([eE][+-]?\d+)?$/;
const TIME_PATTERN = /^(\d{1,2}):(\d{2})(?::(\d{2}(?:\.\d+)?))?$/;
const SLASH_DATE_PATTERN = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/;
const DOT_DATE_PATTERN = /^(\d{1,2})\.(\d{1,2})\.(\d{4})$/;
const ISO_DATE_PATTERN = /^(\d{4})-(\d{2})-(\d{2})$/;

/**
 * Decodes an encoded value. Never throws: a value that is not encoded, has an unknown marker
 * or cannot be parsed is returned as a `string` holding the original text.
 * Dates are read as `MM/dd/yyyy` (the invariant culture), `dd.MM.yyyy` or `yyyy-MM-dd`.
 * @param raw - The text to decode, for example `[I:4]`.
 * @returns The decoded value.
 */
export function parseEncoded(raw: string): EncodedValue {
  const match = ENCODED_PATTERN.exec(raw);
  if (!match) {
    return { kind: "string", value: raw };
  }
  const [, marker, body] = match;
  return decodeBody(marker ?? "", (body ?? "").trim()) ?? { kind: "string", value: raw };
}

/**
 * Decodes an encoded integer, such as `[I:4]`.
 * @param raw - The text to decode.
 * @returns The integer, or `undefined` when the text is not an encoded integer.
 */
export function parseEncodedInt(raw: string): number | undefined {
  const value = parseEncoded(raw);
  return value.kind === "int" ? value.value : undefined;
}

/**
 * Formats a decoded value for display, like `CultureDataFormatter.LocalizeEncoded`.
 * @param value - The decoded value.
 * @param locale - A BCP 47 locale such as `nb-NO`. Defaults to the runtime's locale.
 * @returns The value as display text.
 */
export function formatEncoded(value: EncodedValue, locale?: string): string {
  switch (value.kind) {
    case "int":
      return new Intl.NumberFormat(locale, { useGrouping: false }).format(value.value);
    case "float":
      return new Intl.NumberFormat(locale, { maximumFractionDigits: 20 }).format(value.value);
    case "money":
      return new Intl.NumberFormat(locale, { minimumFractionDigits: 2 }).format(value.value);
    case "date":
      return formatUtc(locale, toUtc(value.date), DATE_FORMAT);
    case "dateTime":
      return formatUtc(locale, toUtc(value.date, value.time), {
        ...DATE_FORMAT,
        ...timeFormatFor(value.time),
      });
    case "time":
      return formatUtc(
        locale,
        toUtc({ year: 2000, month: 1, day: 1 }, value.time),
        timeFormatFor(value.time),
      );
    case "timeSpan":
      return formatTimeSpan(value.seconds);
    case "intArray":
      return value.values.join(", ");
    case "binary":
      return `Binary data (${value.data.length} characters)`;
    case "string":
      return value.value;
  }
}

/**
 * Decodes an encoded value and formats it for display, like `CultureDataFormatter.LocalizeEncoded`.
 * @param raw - The text to decode, for example `[DT:12/31/2013 23:59:59]`.
 * @param locale - A BCP 47 locale such as `nb-NO`. Defaults to the runtime's locale.
 * @returns The value as display text. Plain strings are returned unchanged.
 */
export function localizeEncoded(raw: string, locale?: string): string {
  return formatEncoded(parseEncoded(raw), locale);
}

function decodeBody(marker: string, body: string): EncodedValue | undefined {
  switch (marker) {
    case "I": {
      const value = parseInteger(body);
      return value === undefined ? undefined : { kind: "int", value };
    }
    case "F":
    case "M": {
      const value = parseNumber(body);
      if (value === undefined) {
        return undefined;
      }
      return marker === "F" ? { kind: "float", value } : { kind: "money", value };
    }
    case "D": {
      const date = parseDate(body);
      return date && { kind: "date", date };
    }
    case "DT":
      return parseDateTime(body);
    case "T": {
      const time = parseTime(body);
      return time && { kind: "time", time };
    }
    case "TS": {
      const seconds = parseNumber(body);
      return seconds === undefined ? undefined : { kind: "timeSpan", seconds };
    }
    case "A":
      return parseIntArray(body);
    case "B":
      return { kind: "binary", data: body };
    default:
      return undefined;
  }
}

function parseInteger(text: string): number | undefined {
  if (!INT_PATTERN.test(text)) {
    return undefined;
  }
  const value = Number(text);
  return Number.isSafeInteger(value) ? value : undefined;
}

function parseNumber(text: string): number | undefined {
  if (!NUMBER_PATTERN.test(text)) {
    return undefined;
  }
  const value = Number(text);
  return Number.isFinite(value) ? value : undefined;
}

function parseIntArray(body: string): EncodedValue | undefined {
  if (body === "") {
    return { kind: "intArray", values: [] };
  }
  const values: number[] = [];
  for (const part of body.split(",")) {
    const value = parseInteger(part.trim());
    if (value === undefined) {
      return undefined;
    }
    values.push(value);
  }
  return { kind: "intArray", values };
}

function parseDateTime(body: string): EncodedValue | undefined {
  const [datePart = "", timePart = "", ...rest] = body.split(/[ T]/);
  if (rest.length > 0) {
    return undefined;
  }
  const date = parseDate(datePart);
  if (!date) {
    return undefined;
  }
  const time = timePart === "" ? { hours: 0, minutes: 0, seconds: 0 } : parseTime(timePart);
  return time && { kind: "dateTime", date, time };
}

function parseDate(text: string): CalendarDate | undefined {
  const slash = SLASH_DATE_PATTERN.exec(text);
  if (slash) {
    return calendarDate(Number(slash[3]), Number(slash[1]), Number(slash[2]));
  }
  const dot = DOT_DATE_PATTERN.exec(text);
  if (dot) {
    return calendarDate(Number(dot[3]), Number(dot[2]), Number(dot[1]));
  }
  const iso = ISO_DATE_PATTERN.exec(text);
  if (iso) {
    return calendarDate(Number(iso[1]), Number(iso[2]), Number(iso[3]));
  }
  return undefined;
}

function calendarDate(year: number, month: number, day: number): CalendarDate | undefined {
  const check = new Date(utcDate(year, month, day));
  const valid =
    check.getUTCFullYear() === year &&
    check.getUTCMonth() === month - 1 &&
    check.getUTCDate() === day;
  return valid ? { year, month, day } : undefined;
}

function parseTime(text: string): TimeOfDay | undefined {
  const match = TIME_PATTERN.exec(text);
  if (!match) {
    return undefined;
  }
  const hours = Number(match[1]);
  const minutes = Number(match[2]);
  const seconds = match[3] === undefined ? 0 : Number(match[3]);
  if (hours > 23 || minutes > 59 || seconds >= 60) {
    return undefined;
  }
  return { hours, minutes, seconds };
}

function toUtc(date: CalendarDate, time?: TimeOfDay): number {
  const timestamp = new Date(utcDate(date.year, date.month, date.day));
  timestamp.setUTCHours(time?.hours ?? 0, time?.minutes ?? 0, Math.floor(time?.seconds ?? 0));
  return timestamp.getTime();
}

/**
 * Midnight UTC on a date. Unlike `Date.UTC`, years 0–99 are not mapped to 1900–1999,
 * so `.NET`'s `DateTime.MinValue` (`01/01/0001`) is kept as year 1.
 * @param year - The full year, for example 1 or 2024.
 * @param month - The month, 1 for January.
 * @param day - The day of the month.
 * @returns The time in milliseconds since the epoch.
 */
function utcDate(year: number, month: number, day: number): number {
  const date = new Date(0);
  date.setUTCFullYear(year, month - 1, day);
  return date.getTime();
}

/** Numeric date with the full year, so year 1 is not shown as `01` and mistaken for 2001. */
const DATE_FORMAT: Intl.DateTimeFormatOptions = {
  year: "numeric",
  month: "numeric",
  day: "numeric",
};

function timeFormatFor(time: TimeOfDay): Intl.DateTimeFormatOptions {
  const withSeconds = Math.floor(time.seconds) !== 0;
  return { hour: "numeric", minute: "2-digit", ...(withSeconds ? { second: "2-digit" } : {}) };
}

function formatUtc(
  locale: string | undefined,
  timestamp: number,
  options: Intl.DateTimeFormatOptions,
): string {
  return new Intl.DateTimeFormat(locale, { ...options, timeZone: "UTC" }).format(timestamp);
}

function formatTimeSpan(totalSeconds: number): string {
  const sign = totalSeconds < 0 ? "-" : "";
  let remaining = Math.round(Math.abs(totalSeconds));
  const parts: string[] = [];
  for (const [unit, size] of [
    ["d", 86_400],
    ["h", 3_600],
    ["m", 60],
  ] as const) {
    const count = Math.floor(remaining / size);
    remaining -= count * size;
    if (count > 0) {
      parts.push(`${count}${unit}`);
    }
  }
  if (remaining > 0 || parts.length === 0) {
    parts.push(`${remaining}s`);
  }
  return sign + parts.join(" ");
}
