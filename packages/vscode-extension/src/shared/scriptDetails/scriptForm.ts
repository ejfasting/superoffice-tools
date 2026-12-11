import type { CRMScriptEntity, ScriptType } from "@superoffice/webapi";
import { isRecord } from "../unknownValue";

/**
 * The script form in the details tab: which `CRMScriptEntity` fields it edits, how they map to and
 * from the entity, and which of them changed. Only types come from `@superoffice/webapi`, so the
 * webview can use this file without bundling the library.
 */

/** The fields the script form edits. Empty text stands for a field the entity does not have. */
export interface ScriptFormValues {
  readonly name: string;
  readonly description: string;
  readonly includeId: string;
  /** Access key used to run the script on the customer pages. */
  readonly accessKey: string;
  /** A `ScriptType` name, such as `CRMScript`, or empty text when the entity has none. */
  readonly scriptType: string;
}

/** What the form shows but does not edit. */
export interface ScriptFormInfo {
  /** Folder path of the script, for example `#Scripts/Customer/Hooks`. */
  readonly folderPath: string;
  /** The script type, such as `CRMScript`, or empty text when the entity has none. */
  readonly scriptType: string;
  readonly uniqueIdentifier: string;
  /** The script's source code, or empty text when it has none. */
  readonly source: string;
  /** When the script was registered, as an ISO date, or `undefined` before it is saved. */
  readonly registered: string | undefined;
  /** When the script was last updated, as an ISO date, or `undefined` before it is saved. */
  readonly updated: string | undefined;
}

/** The values a script form starts from, sent by the host after loading or saving. */
export interface ScriptFormData {
  /**
   * Increases every time the host loads or saves the script, so the tab knows that edits made
   * before it belong to older values and drops them.
   */
  readonly revision: number;
  readonly values: ScriptFormValues;
  readonly info: ScriptFormInfo;
}

/** The user's unsaved edits, kept by the tab while it is hidden. */
export interface ScriptFormEdits {
  /** The {@link ScriptFormData.revision} the edits were made on. */
  readonly revision: number;
  readonly values: ScriptFormValues;
}

/** The fields of a saved script that the form can change. */
export type ScriptFieldChanges = Partial<
  Pick<CRMScriptEntity, "name" | "description" | "includeId" | "accessKey">
>;

/** The form's label for each field it can change, for telling the user what a save changes. */
const FIELD_LABELS: Readonly<Record<keyof ScriptFieldChanges, string>> = {
  name: "Name",
  description: "Description",
  includeId: "Include ID",
  accessKey: "Access key",
};

/** The script types a new script can have. */
export const SCRIPT_TYPES: readonly string[] = ["CRMScript", "JavaScript"];

/**
 * Tells whether text names a script type a new script can have.
 * @param value - The text.
 * @returns `true` for `CRMScript` or `JavaScript`.
 */
function isScriptType(value: string): value is ScriptType {
  return SCRIPT_TYPES.includes(value);
}

/**
 * Reads the form's fields from a script entity.
 * @param entity - The script, as loaded, created by default or returned by a save.
 * @returns The values the form starts with.
 */
export function toScriptFormValues(entity: CRMScriptEntity): ScriptFormValues {
  return {
    name: entity.name ?? "",
    description: entity.description ?? "",
    includeId: entity.includeId ?? "",
    accessKey: entity.accessKey ?? "",
    scriptType: entity.scriptType ?? "",
  };
}

/**
 * Reads what the form shows but does not edit from a script entity.
 * @param entity - The script.
 * @param folderPath - The path of the script's folder.
 * @returns The read-only information.
 */
export function toScriptFormInfo(entity: CRMScriptEntity, folderPath: string): ScriptFormInfo {
  return {
    folderPath,
    scriptType: entity.scriptType ?? "",
    uniqueIdentifier: entity.uniqueIdentifier ?? "",
    // The entity has two source fields, and which one holds the code depends on the script type:
    // a JavaScript script fills `sourceCode`, a CRMScript script sends it empty and fills `source`.
    source: entity.sourceCode || entity.source || "",
    registered: isoDate(entity.registered),
    updated: isoDate(entity.updated),
  };
}

/**
 * Puts the form's values into a script entity, for creating a script.
 * @param entity - The entity to start from, for example the default entity of a new script.
 * @param values - The form's values.
 * @returns A copy of the entity with the form's fields.
 */
export function applyScriptForm(
  entity: CRMScriptEntity,
  values: ScriptFormValues,
): CRMScriptEntity {
  return {
    ...entity,
    name: values.name,
    description: values.description,
    includeId: values.includeId,
    accessKey: values.accessKey,
    // scriptFormProblems has already required a type from SCRIPT_TYPES; the check only turns the
    // text into the library's enum type.
    scriptType: isScriptType(values.scriptType) ? values.scriptType : entity.scriptType,
  };
}

/**
 * Lists the fields the user changed, for updating a saved script. The script type is never part of
 * it: changing the type of a saved script without its source code is not offered.
 * @param original - The entity the form started from.
 * @param values - The form's values.
 * @returns Only the changed fields, empty when nothing changed.
 */
export function changedScriptFields(
  original: CRMScriptEntity,
  values: ScriptFormValues,
): ScriptFieldChanges {
  const before = toScriptFormValues(original);
  const changes: ScriptFieldChanges = {};
  if (values.name !== before.name) {
    changes.name = values.name;
  }
  if (values.description !== before.description) {
    changes.description = values.description;
  }
  if (values.includeId !== before.includeId) {
    changes.includeId = values.includeId;
  }
  if (values.accessKey !== before.accessKey) {
    changes.accessKey = values.accessKey;
  }
  return changes;
}

/**
 * Names the changed fields as the form labels them.
 * @param changes - The changed fields.
 * @returns The labels, for example `["Name", "Include ID"]`.
 */
export function changedFieldLabels(changes: ScriptFieldChanges): string[] {
  return Object.entries(FIELD_LABELS)
    .filter(([field]) => field in changes)
    .map(([, label]) => label);
}

/**
 * Tells whether two sets of form values are the same.
 * @param a - One set of values.
 * @param b - The other.
 * @returns `true` when every field is equal.
 */
export function sameScriptForm(a: ScriptFormValues, b: ScriptFormValues): boolean {
  return (
    a.name === b.name &&
    a.description === b.description &&
    a.includeId === b.includeId &&
    a.accessKey === b.accessKey &&
    a.scriptType === b.scriptType
  );
}

/**
 * Tells whether the form requires an include ID. A new script needs one, since it is opened in the
 * workspace in a file named after it. A saved script that has one keeps it, since other scripts
 * include it by that ID and its downloaded file is named after it.
 * @param start - The values the form started from.
 * @param isNew - Whether the script is not saved yet.
 * @returns `true` when the include ID may not be left empty.
 */
export function requiresIncludeId(start: ScriptFormValues, isNew: boolean): boolean {
  return isNew || start.includeId.trim() !== "";
}

/**
 * Lists what keeps the form from being saved.
 * @param values - The form's values.
 * @param start - The values the form started from.
 * @param isNew - Whether the script is not saved yet; only a new script chooses its type.
 * @returns One sentence per problem, empty when the form can be saved.
 */
export function scriptFormProblems(
  values: ScriptFormValues,
  start: ScriptFormValues,
  isNew: boolean,
): string[] {
  const problems: string[] = [];
  if (values.name.trim() === "") {
    problems.push("Enter a name.");
  }
  if (requiresIncludeId(start, isNew) && values.includeId.trim() === "") {
    problems.push("Enter an include ID.");
  }
  if (isNew && !SCRIPT_TYPES.includes(values.scriptType)) {
    problems.push("Choose a script type.");
  }
  return problems;
}

/**
 * Checks that a value from a webview message or saved state is a set of form values.
 * @param value - Any value.
 * @returns `true` when every field has the right type.
 */
export function isScriptFormValues(value: unknown): value is ScriptFormValues {
  return (
    isRecord(value) &&
    typeof value.name === "string" &&
    typeof value.description === "string" &&
    typeof value.includeId === "string" &&
    typeof value.accessKey === "string" &&
    typeof value.scriptType === "string"
  );
}

/**
 * Checks a saved value for the tab's unsaved edits.
 * @param value - Any value.
 * @returns `true` for `null` (no edits) or edits with a revision and form values.
 */
export function isScriptFormEditsOrNull(value: unknown): value is ScriptFormEdits | null {
  return (
    value === null ||
    (isRecord(value) && typeof value.revision === "number" && isScriptFormValues(value.values))
  );
}

/**
 * Turns an entity date into an ISO date, so it survives the message to the webview.
 * @param value - The date; typed as `Date`, but read defensively since it comes from the server.
 * @returns The ISO date, or `undefined` when there is no valid date.
 */
function isoDate(value: unknown): string | undefined {
  if (value instanceof Date) {
    return Number.isNaN(value.getTime()) ? undefined : value.toISOString();
  }
  return typeof value === "string" && value !== "" ? value : undefined;
}
