import type { CRMScriptEntity } from "@superoffice/webapi";
import { window } from "vscode";
import type { IExplorerStore } from "../services/explorerStore";
import type { IHttpService } from "../services/httpService";
import type { IScriptService } from "../services/scriptService";
import { SessionExpiredError } from "../shared/auth/sessionGuard";
import { errorSentence } from "../shared/errors";
import type { LoadState } from "../shared/explorer/explorerData";
import {
  applyScriptForm,
  changedFieldLabels,
  changedScriptFields,
  isScriptFormValues,
  scriptFormProblems,
  toScriptFormInfo,
  toScriptFormValues,
} from "../shared/scriptDetails/scriptForm";
import type { ScriptFormData, ScriptFormValues } from "../shared/scriptDetails/scriptForm";
import type { ScriptFormContent } from "../shared/webviewProtocol/messages";
import { confirmTenantChange } from "./tenantChangeConfirmation";

/** The services a script form uses. */
export interface ScriptFormDependencies {
  readonly httpService: IHttpService;
  /** Refreshed after a save, so the explorer shows the new name or the new script. */
  readonly explorerStore: IExplorerStore;
  /** Opens a created script in the workspace. */
  readonly scriptService: IScriptService;
  /** The signed-in tenant's WebAPI address, or `undefined` when signed out. */
  readonly currentWebApiUri: () => string | undefined;
}

/** What a script form needs from the editor tab it is shown in. */
export interface ScriptTabView {
  /**
   * Shows the form's state in the tab. Does nothing once the tab is closed.
   * @param content - What the tab shows.
   */
  show(content: ScriptFormContent): void;
  /**
   * Tells whether the tab was closed, by the user or by a sign-out.
   * @returns `true` once the tab is closed.
   */
  isClosed(): boolean;
  /**
   * Changes the tab's title.
   * @param title - The new title.
   */
  setTitle(title: string): void;
  /**
   * Files the tab under a saved script, so opening that script brings this tab to the front.
   * @param primaryKey - The script's primary key.
   */
  rekey(primaryKey: number): void;
}

/** Which script a form shows: a saved one, or a new one in a folder. */
export interface ScriptFormTarget {
  /** The saved script's primary key, or `undefined` for a new script. */
  readonly primaryKey: number | undefined;
  /** The folder a new script is created in; not used for a saved script. */
  readonly hierarchyId: number | undefined;
  /** Path of the script's folder, for example `#Scripts/Customer/Hooks`. */
  readonly folderPath: string;
}

/**
 * The host side of a script details tab: loads the script, or a new script's defaults, and
 * confirms and saves the form. The tab only sees {@link ScriptFormTab.content}; the entity and the
 * folder ID stay here.
 */
export class ScriptFormTab {
  /** The script's primary key, or `undefined` while a new script is not saved yet. */
  private primaryKey: number | undefined;
  /** The entity the form started from: as loaded, as created by default, or as the last save returned it. */
  private entity: CRMScriptEntity | undefined;
  /** Counts loads and saves; see {@link ScriptFormData.revision}. */
  private revision = 0;
  /** The script's values, or why they could not be loaded. */
  private loadState: LoadState<ScriptFormData> = { status: "idle" };
  /** Set from the first Save until it finishes, including while the confirmation is open. */
  private saving = false;
  /** Why the last save failed, or `undefined`. */
  private saveError: string | undefined;
  /** The tenant the form was opened for; it never saves to, or writes files for, another one. */
  private readonly webApiUri: string | undefined;

  /**
   * @param target - The script, or the folder of a new one.
   * @param deps - The services the form uses.
   * @param view - The tab the form is shown in.
   */
  constructor(
    private readonly target: ScriptFormTarget,
    private readonly deps: ScriptFormDependencies,
    private readonly view: ScriptTabView,
  ) {
    this.primaryKey = target.primaryKey;
    this.webApiUri = deps.currentWebApiUri();
  }

  /**
   * What the tab shows.
   * @returns The form's state, without the entity.
   */
  public content(): ScriptFormContent {
    return {
      kind: "script",
      primaryKey: this.primaryKey,
      load: this.loadState,
      saving: this.saving,
      saveError: this.saveError,
    };
  }

  /**
   * Loads the saved script, or a new script's default values, into the form.
   * @returns Resolves once the form shows the script or the error.
   */
  public async load(): Promise<void> {
    if (this.loadState.status === "loading") {
      return;
    }
    this.loadState = { status: "loading" };
    this.show();
    try {
      this.setEntity(await this.fetchEntity());
    } catch (error) {
      if (error instanceof SessionExpiredError) {
        return; // Signing out closes the tab.
      }
      this.loadState = { status: "error", message: errorSentence(error) };
      this.show();
    }
  }

  /**
   * Checks, confirms and saves the form: creates a new script, or updates only the changed fields
   * of a saved one. A second Save while one is running is ignored.
   * @param values - The form's values from the webview, checked here again.
   * @returns Resolves once the save has finished, failed or been cancelled.
   */
  public async save(values: unknown): Promise<void> {
    const { entity } = this;
    if (this.saving || !entity || !isScriptFormValues(values)) {
      return;
    }
    const isNew = this.primaryKey === undefined;
    const problems = scriptFormProblems(values, toScriptFormValues(entity), isNew);
    this.saveError = problems.length > 0 ? problems.join(" ") : undefined;
    if (this.saveError === undefined) {
      this.saving = true;
      this.show();
      await this.confirmAndSave(entity, values);
      this.saving = false;
    }
    this.show();
  }

  /**
   * Fetches the saved script, or a new script's default values in the target folder.
   * @returns The entity the form starts from.
   */
  private async fetchEntity(): Promise<CRMScriptEntity> {
    const { httpService } = this.deps;
    if (this.primaryKey !== undefined) {
      return httpService.getScriptEntity(this.primaryKey);
    }
    const entity = await httpService.createDefaultScriptEntity();
    return { ...entity, hierarchyId: this.target.hierarchyId };
  }

  /**
   * Asks for confirmation and sends the save. A failure is kept in `saveError`.
   * @param entity - The entity the form started from.
   * @param values - The checked form values.
   * @returns Resolves once the save has finished, failed or been cancelled.
   */
  private async confirmAndSave(entity: CRMScriptEntity, values: ScriptFormValues): Promise<void> {
    const { httpService } = this.deps;
    try {
      if (this.primaryKey === undefined) {
        const create = await confirmTenantChange(
          `Create ${values.name} in ${this.target.folderPath}?`,
          "This creates the script in the signed-in tenant.",
          "Create",
        );
        if (create && this.sameSession()) {
          this.afterCreate(await httpService.saveScriptEntity(applyScriptForm(entity, values)));
        }
        return;
      }
      const changes = changedScriptFields(entity, values);
      const labels = changedFieldLabels(changes);
      const update =
        labels.length > 0 &&
        (await confirmTenantChange(
          `Save changes to ${values.name}?`,
          `This changes ${labels.join(", ")} in the signed-in tenant. The source code is not changed.`,
          "Save",
        ));
      if (update && this.sameSession()) {
        this.afterSave(await httpService.patchScriptEntity(this.primaryKey, changes));
      }
    } catch (error) {
      // Signing out closes the tab, so an expired session needs no message here.
      this.saveError = error instanceof SessionExpiredError ? undefined : errorSentence(error);
    }
  }

  /**
   * Files the created script under its primary key, opens it in the workspace and shows it. The
   * script exists either way, so this also runs when the user closed the tab meanwhile.
   * @param saved - The script as SuperOffice returned it.
   */
  private afterCreate(saved: CRMScriptEntity): void {
    if (!this.sameSession()) {
      return; // The script was created in a tenant that is no longer signed in, so nothing is written here.
    }
    const primaryKey = saved.ejscriptId ?? 0;
    if (primaryKey <= 0) {
      void this.deps.explorerStore.load();
      // Without the ID, another Save would create a second script, so the form is not shown again.
      this.entity = undefined;
      this.loadState = {
        status: "error",
        message:
          "SuperOffice created the script but did not return its ID. Open it from the explorer instead.",
      };
      return;
    }
    this.primaryKey = primaryKey;
    void this.openLocally(saved);
    this.view.rekey(primaryKey);
    this.afterSave(saved);
  }

  /**
   * Refreshes the explorer, then makes the saved script the one the form starts from and names
   * the tab after it, unless the tab was closed meanwhile.
   * @param saved - The script as SuperOffice returned it.
   */
  private afterSave(saved: CRMScriptEntity): void {
    if (!this.sameSession()) {
      return;
    }
    void this.deps.explorerStore.load();
    if (this.view.isClosed()) {
      return;
    }
    this.setEntity(saved);
    this.view.setTitle(saved.name ?? "Script");
    window.setStatusBarMessage(`Saved ${saved.name ?? "the script"}.`, 3000);
  }

  /**
   * Makes an entity the one the form starts from, so edits made before it are dropped.
   * @param entity - The entity.
   */
  private setEntity(entity: CRMScriptEntity): void {
    this.entity = entity;
    this.revision++;
    const data: ScriptFormData = {
      revision: this.revision,
      values: toScriptFormValues(entity),
      info: toScriptFormInfo(entity, this.target.folderPath),
    };
    this.loadState = { status: "loaded", data };
    this.show();
  }

  /**
   * Opens a script that was just created in the workspace, as Download would. A failure is shown
   * on its own: the script itself was created, so the save did not fail.
   * @param saved - The created script.
   * @returns Resolves once the file is open or the error is shown.
   */
  private async openLocally(saved: CRMScriptEntity): Promise<void> {
    try {
      await this.deps.scriptService.openNewScript(saved, this.target.folderPath);
    } catch (error) {
      window.showErrorMessage(
        `Created ${saved.name ?? "the script"}, but could not open it locally: ${errorSentence(error)}`,
      );
    }
  }

  /**
   * Tells whether the tenant the form was opened for is still signed in. A sign-out or tenant
   * switch closes the tab, but a save already past its confirmation would otherwise go on.
   * @returns `true` when the same tenant is signed in.
   */
  private sameSession(): boolean {
    return this.webApiUri !== undefined && this.deps.currentWebApiUri() === this.webApiUri;
  }

  private show(): void {
    this.view.show(this.content());
  }
}
