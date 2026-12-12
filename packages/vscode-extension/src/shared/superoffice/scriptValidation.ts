import type { CRMScriptEntity } from "@superoffice/webapi";
import { isRecord } from "../unknownValue";

/** Why SuperOffice rejected a script's code when it was saved. */
export interface ScriptValidationProblem {
  /** SuperOffice's error message. */
  readonly message: string;
  /** The line with the error, counted from 1, or `undefined` when SuperOffice gave none. */
  readonly line: number | undefined;
}

/**
 * Reads the validation result of a saved script. SuperOffice reports invalid TypeScript in
 * `validationResult` rather than through the HTTP status, so it must be checked after every save.
 * The library's converters give `null` for missing parts, so each is checked.
 * @param scriptEntity - The script as the save returned it.
 * @returns The problem, or `undefined` when the code is valid or the result does not say otherwise.
 */
export function validationProblemOf(
  scriptEntity: CRMScriptEntity,
): ScriptValidationProblem | undefined {
  const result = scriptEntity.validationResult;
  if (!result || result.valid !== false) {
    return undefined;
  }
  const info = result.errorInformation;
  const message = info?.errorMessage || result.errorMessage || "SuperOffice gave no reason.";
  const line = info?.lineNumber ?? result.lineNumber;
  return { message, line: typeof line === "number" && line > 0 ? line : undefined };
}

/**
 * Finds the script in the body of a failed save that carries a validation result. SuperOffice may
 * answer invalid TypeScript with an error status and the script in the body; that body is the
 * answer to read, not an error. A 401 is never one: the session guard must see it.
 * @param error - The caught value, as thrown by the axios-based client.
 * @returns The response body (the script in SuperOffice's JSON), or `undefined` when the error is
 * anything else.
 */
export function validationBodyOf(error: unknown): Readonly<Record<string, unknown>> | undefined {
  const response = isRecord(error) ? error["response"] : undefined;
  if (!isRecord(response) || response["status"] === 401) {
    return undefined;
  }
  const body = response["data"];
  return isRecord(body) && isRecord(body["ValidationResult"]) ? body : undefined;
}
