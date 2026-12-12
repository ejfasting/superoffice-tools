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
