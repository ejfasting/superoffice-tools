import type { CRMScriptEntity } from "@superoffice/webapi";

/**
 * Reads a script's code. SuperOffice keeps CRMScript code in `source` and TypeScript code in
 * `sourceCode`, and leaves the other field empty.
 * @param scriptEntity - The script, as SuperOffice returned it.
 * @returns The code, or an empty string when the script has none.
 */
export function scriptSourceOf(scriptEntity: CRMScriptEntity): string {
  // Compared by name, as `scriptForm.ts` does: the library's `ScriptType` enum cannot be loaded
  // outside the bundle, so `shared/` only imports its types.
  const scriptType: string | undefined = scriptEntity.scriptType;
  if (scriptType === "CRMScript") {
    return scriptEntity.source ?? "";
  }
  return scriptEntity.sourceCode ?? "";
}
