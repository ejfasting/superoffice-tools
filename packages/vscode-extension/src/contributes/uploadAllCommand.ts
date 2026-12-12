import { CancellationToken, Progress, ProgressLocation, window } from "vscode";
import type { ChangedScript } from "../services/changeTracker";
import {
  ScriptConflictError,
  ScriptDeletedError,
  ScriptNotLinkedError,
  ScriptValidationError,
  UnsupportedScriptFileError,
  WrongTenantError,
} from "../services/scriptUploadService";
import type { IScriptUploadService } from "../services/scriptUploadService";
import { NotSignedInError, TenantChangedError } from "../shared/auth/sessionGuard";
import { errorSentence } from "../shared/errors";
import {
  CRMSCRIPT_FILE_EXTENSION,
  TYPESCRIPT_FILE_EXTENSION,
} from "../shared/explorer/scriptFilePath";
import { uploadAllPrompt, uploadAllSummary } from "../shared/explorer/scriptUpload";
import type { SkippedUpload, UploadAllResult } from "../shared/explorer/scriptUpload";
import type { CommandDependencies } from "./commands";
import { hasUnsavedEdits, showUploadError } from "./uploadCommands";

/** The changed scripts Upload All can send to the signed-in tenant, and the ones it leaves out. */
interface UploadAllPlan {
  readonly ready: readonly ChangedScript[];
  readonly skipped: readonly SkippedUpload[];
  readonly tenant: string;
}

/**
 * Uploads every changed script that can go to the signed-in tenant, one after another, after one
 * confirmation. A script that cannot be uploaded is skipped; signing out stops the run. Ends with
 * one summary. The handler of the Changes tab's Upload All button, registered in `commands.ts`.
 * @param deps - The services the commands use.
 * @returns Resolves once the run has ended and the summary is shown, or the user declined.
 */
export async function uploadAllChanges(deps: CommandDependencies): Promise<void> {
  const uploads = deps.scriptUploadService;
  const scripts = deps.changeTracker?.getChangedScripts() ?? [];
  if (!uploads || scripts.length === 0) {
    return;
  }
  const plan = planUploadAll(deps, uploads, scripts);
  if (!plan) {
    return;
  }
  if (plan.ready.length === 0) {
    const result = {
      uploadedCount: 0,
      skipped: plan.skipped,
      stopped: undefined,
      notTriedCount: 0,
    };
    window.showWarningMessage(uploadAllSummary(result));
    return;
  }
  const unsaved = plan.ready.filter((script) => hasUnsavedEdits(script.fileUri));
  if (unsaved.length > 0) {
    const names = unsaved.map((script) => script.name).join(", ");
    window.showErrorMessage(`Save ${names} before uploading.`);
    return;
  }
  if (!(await confirmUploadAll(plan))) {
    return;
  }
  const result = await window.withProgress(
    { location: ProgressLocation.Notification, title: "Uploading scripts", cancellable: true },
    (progress, token) => uploadEach(deps, uploads, plan, progress, token),
  );
  const summary = uploadAllSummary(result);
  if (result.skipped.length > 0 || result.stopped !== undefined) {
    window.showWarningMessage(summary);
  } else {
    window.showInformationMessage(summary);
  }
}

/**
 * Sorts the changed scripts into those that can be uploaded and those that cannot.
 * @param deps - The services the commands use, to tell a signed-out user.
 * @param uploads - The upload service, which checks each script.
 * @param scripts - The changed scripts.
 * @returns The plan, or `undefined` when nobody is signed in (the user has been told).
 */
function planUploadAll(
  deps: CommandDependencies,
  uploads: IScriptUploadService,
  scripts: readonly ChangedScript[],
): UploadAllPlan | undefined {
  const ready: ChangedScript[] = [];
  const skipped: SkippedUpload[] = [];
  let tenant = "";
  for (const script of scripts) {
    try {
      tenant = uploads.checkTarget(script).link.tenant;
      ready.push(script);
    } catch (error) {
      if (error instanceof NotSignedInError) {
        showUploadError(deps, script, error);
        return undefined;
      }
      skipped.push({ name: script.name, reason: skipReasonOf(error) });
    }
  }
  return { ready, skipped, tenant };
}

/**
 * Asks, in a modal, whether to upload the scripts.
 * @param plan - The scripts to upload, the ones left out, and the tenant.
 * @returns `true` when the user chose Upload.
 */
async function confirmUploadAll(plan: UploadAllPlan): Promise<boolean> {
  const names = plan.ready.map((script) => script.name);
  const { title, detail } = uploadAllPrompt(names, plan.skipped, plan.tenant);
  const upload = "Upload";
  const choice = await window.showWarningMessage(title, { modal: true, detail }, upload);
  return choice === upload;
}

/**
 * Uploads the planned scripts one after another, like the batch download in `ScriptService`.
 * @param deps - The services the commands use, to keep conflict snapshots.
 * @param uploads - The upload service.
 * @param plan - The scripts to upload, and the ones already left out.
 * @param progress - Shows which script is being uploaded.
 * @param token - Checked before each script; a script already being uploaded is finished.
 * @returns How the run ended.
 */
async function uploadEach(
  deps: CommandDependencies,
  uploads: IScriptUploadService,
  plan: UploadAllPlan,
  progress: Progress<{ message?: string; increment?: number }>,
  token: CancellationToken,
): Promise<UploadAllResult> {
  const skipped = [...plan.skipped];
  const total = plan.ready.length;
  let uploadedCount = 0;
  for (const [index, script] of plan.ready.entries()) {
    const notTriedCount = total - index;
    if (token.isCancellationRequested) {
      return { uploadedCount, skipped, stopped: "cancelled", notTriedCount };
    }
    progress.report({ message: `${index + 1} of ${total}: ${script.name}` });
    const outcome = await uploadOne(deps, uploads, script);
    if (outcome.kind === "stopped") {
      return { uploadedCount, skipped, stopped: outcome.reason, notTriedCount };
    }
    if (outcome.kind === "uploaded") {
      uploadedCount++;
    } else {
      skipped.push({ name: script.name, reason: outcome.reason });
    }
    progress.report({ increment: 100 / total });
  }
  return { uploadedCount, skipped, stopped: undefined, notTriedCount: 0 };
}

/** What happened to one script of an Upload All run. */
type UploadOutcome =
  | { readonly kind: "uploaded" }
  | { readonly kind: "skipped"; readonly reason: string }
  /** The remaining uploads would fail the same way, so the run stops. */
  | { readonly kind: "stopped"; readonly reason: "signedOut" | "tenantChanged" };

/**
 * Uploads one script of an Upload All run.
 * @param deps - The services the commands use, to keep conflict snapshots.
 * @param uploads - The upload service.
 * @param script - The script.
 * @returns Whether it was uploaded, skipped (and why), or the run must stop.
 */
async function uploadOne(
  deps: CommandDependencies,
  uploads: IScriptUploadService,
  script: ChangedScript,
): Promise<UploadOutcome> {
  // Checked again: the user may have edited the file while earlier scripts were uploading.
  if (hasUnsavedEdits(script.fileUri)) {
    return { kind: "skipped", reason: "has unsaved edits" };
  }
  try {
    await uploads.upload(script);
    return { kind: "uploaded" };
  } catch (error) {
    if (error instanceof NotSignedInError) {
      return { kind: "stopped", reason: "signedOut" };
    }
    if (error instanceof TenantChangedError) {
      return { kind: "stopped", reason: "tenantChanged" };
    }
    if (error instanceof ScriptConflictError) {
      // Kept so that Upload on the row, and its Show Diff, find the conflict afterwards.
      deps.conflictSnapshots.setSnapshot(script.fileUri, error.serverSource);
    }
    return { kind: "skipped", reason: skipReasonOf(error) };
  }
}

/**
 * Says briefly why a script was skipped; the summary puts it after the file name.
 * @param error - Why the script could not be uploaded.
 * @returns The reason, for example "changed in SuperOffice".
 */
function skipReasonOf(error: unknown): string {
  if (error instanceof ScriptNotLinkedError) {
    // No semicolon: the summary separates the skipped scripts with them.
    return "was downloaded before upload was supported (download it again to upload it)";
  }
  if (error instanceof WrongTenantError) {
    return `was downloaded from ${error.linkedTenant}`;
  }
  if (error instanceof UnsupportedScriptFileError) {
    return `is not a ${CRMSCRIPT_FILE_EXTENSION} or ${TYPESCRIPT_FILE_EXTENSION} file`;
  }
  if (error instanceof ScriptConflictError) {
    return "changed in SuperOffice";
  }
  if (error instanceof ScriptValidationError) {
    return error.line === undefined ? "has an error" : `has an error on line ${error.line}`;
  }
  if (error instanceof ScriptDeletedError) {
    return "no longer exists in SuperOffice";
  }
  return `failed: ${errorSentence(error)}`;
}
