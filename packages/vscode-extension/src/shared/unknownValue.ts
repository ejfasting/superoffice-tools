/**
 * Tells whether a value is a plain object, so its fields can be read.
 * @param value - Any value, for example parsed JSON or a command argument.
 * @returns `true` for an object that is not `null` and not an array.
 */
export function isRecord(value: unknown): value is Readonly<Record<string, unknown>> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/**
 * Reads a string field of a value of unknown type.
 * @param value - Any value.
 * @param key - The field name.
 * @returns The field's value, or `undefined` when `value` is not an object or the field is not a string.
 */
export function stringField(value: unknown, key: string): string | undefined {
  const field = isRecord(value) ? value[key] : undefined;
  return typeof field === "string" ? field : undefined;
}

/**
 * Reads a number field of a value of unknown type.
 * @param value - Any value.
 * @param key - The field name.
 * @returns The field's value, or `undefined` when `value` is not an object or the field is not a number.
 */
export function numberField(value: unknown, key: string): number | undefined {
  const field = isRecord(value) ? value[key] : undefined;
  return typeof field === "number" ? field : undefined;
}

/**
 * Parses JSON text without throwing.
 * @param text - The text to parse.
 * @returns The parsed value, or `undefined` when the text is not valid JSON.
 */
export function parseJson(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    return undefined;
  }
}

/**
 * Parses JSON text that should hold an object of strings, such as a path → hash index.
 * @param text - The text to parse.
 * @returns The string fields; fields of other types are left out. Empty when the text is not a JSON object.
 */
export function parseStringRecord(text: string): Record<string, string> {
  const value = parseJson(text);
  if (!isRecord(value)) {
    return {};
  }
  const result: Record<string, string> = {};
  for (const [key, field] of Object.entries(value)) {
    if (typeof field === "string") {
      result[key] = field;
    }
  }
  return result;
}

/**
 * Tells whether a value is a string.
 * @param value - Any value.
 * @returns `true` for a string.
 */
export function isString(value: unknown): value is string {
  return typeof value === "string";
}

/**
 * Tells whether a value is an array of strings.
 * @param value - Any value.
 * @returns `true` for an array whose items are all strings.
 */
export function isStringArray(value: unknown): value is readonly string[] {
  return Array.isArray(value) && value.every(isString);
}

/**
 * Tells whether a value is an object whose fields are all strings.
 * @param value - Any value.
 * @returns `true` for such an object, including an empty one.
 */
export function isStringRecord(value: unknown): value is Readonly<Record<string, string>> {
  return isRecord(value) && Object.values(value).every(isString);
}

/**
 * Makes a guard for one of a fixed set of strings, such as the tabs of a view.
 * @param allowed - The allowed values.
 * @returns A guard that accepts exactly those values.
 */
export function oneOf<const T extends string>(
  allowed: readonly T[],
): (value: unknown) => value is T {
  return (value: unknown): value is T => allowed.some((item) => item === value);
}
