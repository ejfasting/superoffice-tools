import { window } from "vscode";

/**
 * Asks before changing the tenant's data, since the tenant may be production.
 * @param message - The question.
 * @param detail - What the change does.
 * @param action - The button that goes ahead.
 * @returns `true` when the user chose the button.
 */
export async function confirmTenantChange(
  message: string,
  detail: string,
  action: string,
): Promise<boolean> {
  const choice = await window.showWarningMessage(message, { modal: true, detail }, action);
  return choice === action;
}
