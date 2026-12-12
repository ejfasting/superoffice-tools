import type { ScriptLink } from "./scriptIndex";

/** Whether a changed script can be uploaded to the signed-in tenant, and if not, why. */
export type UploadTarget =
  | { readonly kind: "ready"; readonly link: ScriptLink }
  /** Its index entry does not say where it came from: it was downloaded before upload existed. */
  | { readonly kind: "notLinked" }
  | { readonly kind: "signedOut" }
  /** It came from another tenant than the one signed in. */
  | { readonly kind: "wrongTenant"; readonly linkedTenant: string; readonly currentTenant: string };

/**
 * Works out whether a changed script can be uploaded to the signed-in tenant.
 * @param link - Where the script came from, or `undefined` when its index entry does not say.
 * @param currentTenant - The signed-in tenant (`contextIdentifier`), or `undefined` when signed out.
 * @returns `ready` with the link, or the reason the upload must stop.
 */
export function uploadTargetOf(
  link: ScriptLink | undefined,
  currentTenant: string | undefined,
): UploadTarget {
  if (!link) {
    return { kind: "notLinked" };
  }
  if (currentTenant === undefined) {
    return { kind: "signedOut" };
  }
  if (link.tenant !== currentTenant) {
    return { kind: "wrongTenant", linkedTenant: link.tenant, currentTenant };
  }
  return { kind: "ready", link };
}

/** A script that Upload All left out, and why. */
export interface SkippedUpload {
  /** The file name. */
  readonly name: string;
  /** What follows the name in the summary, for example "changed in SuperOffice". */
  readonly reason: string;
}

/** How an Upload All run ended. */
export interface UploadAllResult {
  readonly uploadedCount: number;
  readonly skipped: readonly SkippedUpload[];
  /** Why the run ended before every script was tried, or `undefined` when it did not. */
  readonly stopped: "signedOut" | "tenantChanged" | "cancelled" | undefined;
  /** How many scripts were not tried because the run stopped. */
  readonly notTriedCount: number;
}

/**
 * The one sentence (or few) that ends an Upload All run, for example
 * "3 scripts uploaded. 1 skipped: onSave.crmscript changed in SuperOffice."
 * @param result - How the run ended.
 * @returns The summary.
 */
export function uploadAllSummary(result: UploadAllResult): string {
  const { uploadedCount, skipped, stopped, notTriedCount } = result;
  const parts: string[] = [];
  if (stopped === "signedOut") {
    parts.push("Upload stopped because you are signed out.");
  } else if (stopped === "tenantChanged") {
    parts.push("Upload stopped because you switched to another tenant.");
  } else if (stopped === "cancelled") {
    parts.push("Upload cancelled.");
  }
  parts.push(uploadedCount === 0 ? "No scripts uploaded." : `${scripts(uploadedCount)} uploaded.`);
  if (skipped.length > 0) {
    // A reason may be a whole error message; its own final period would clash with the list's.
    const list = skipped.map(({ name, reason }) => `${name} ${reason.replace(/[.!?]+$/, "")}`);
    parts.push(`${skipped.length} skipped: ${list.join("; ")}.`);
  }
  if (notTriedCount > 0) {
    parts.push(`${scripts(notTriedCount)} not tried.`);
  }
  return parts.join(" ");
}

/** How many scripts a confirmation lists by name before it says "and N more". */
const MAX_LISTED = 5;

/** The text of Upload All's confirmation. */
export interface UploadAllPrompt {
  readonly title: string;
  /** The modal's detail text; paragraphs are separated by blank lines. */
  readonly detail: string;
}

/**
 * Builds Upload All's confirmation: which scripts go to which tenant, and which are skipped and why.
 * @param names - The file names of the scripts to upload; at least one.
 * @param skipped - The changed scripts that are left out, with the reasons the summary uses.
 * @param tenant - The tenant the scripts go to.
 * @returns The title and detail text.
 */
export function uploadAllPrompt(
  names: readonly string[],
  skipped: readonly SkippedUpload[],
  tenant: string,
): UploadAllPrompt {
  const one = names.length === 1;
  const paragraphs = [
    one
      ? "Your local version replaces the script's code in SuperOffice."
      : "Your local versions replace the scripts' code in SuperOffice.",
  ];
  if (!one) {
    paragraphs.push(`To upload: ${listNames(names)}.`);
  }
  if (skipped.length > 0) {
    const lines = skipped
      .slice(0, MAX_LISTED)
      .map(({ name, reason }) => `${name} ${reason.replace(/[.!?]+$/, "")}.`);
    if (skipped.length > MAX_LISTED) {
      lines.push(`And ${skipped.length - MAX_LISTED} more.`);
    }
    paragraphs.push(["Skipped:", ...lines].join("\n"));
  }
  const what = one ? names.join("") : scripts(names.length);
  return { title: `Upload ${what} to ${tenant}?`, detail: paragraphs.join("\n\n") };
}

/**
 * Lists names in a sentence: the first few, then how many more.
 * @param names - The names.
 * @returns For example "a, b and c", or "a, b, c, d, e and 3 more".
 */
function listNames(names: readonly string[]): string {
  const shown = names.slice(0, MAX_LISTED);
  const more = names.length - shown.length;
  if (more > 0) {
    return `${shown.join(", ")} and ${more} more`;
  }
  if (shown.length < 2) {
    return shown.join("");
  }
  return `${shown.slice(0, -1).join(", ")} and ${shown.slice(-1).join("")}`;
}

/**
 * Counts scripts in words.
 * @param count - How many.
 * @returns For example "1 script" or "3 scripts".
 */
function scripts(count: number): string {
  return `${count} ${count === 1 ? "script" : "scripts"}`;
}
