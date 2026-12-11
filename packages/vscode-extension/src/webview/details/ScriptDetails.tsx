import type { ReactElement } from "react";
import {
  isScriptFormEditsOrNull,
  requiresIncludeId,
  sameScriptForm,
  scriptFormProblems,
} from "../../shared/scriptDetails/scriptForm";
import type {
  ScriptFormData,
  ScriptFormEdits,
  ScriptFormValues,
} from "../../shared/scriptDetails/scriptForm";
import type {
  DetailsToExtensionMessage,
  ScriptFormContent,
} from "../../shared/webviewProtocol/messages";
import { Codicon } from "../components/Codicon";
import { LoadStateView } from "../components/LoadStateView";
import { PageHeader } from "../components/PageHeader";
import { ErrorMessage, Note } from "../components/Status";
import { usePersistedState } from "../host/usePersistedState";
import { ScriptFields, ScriptInfoList, ScriptSource } from "./ScriptFields";

/** Props for {@link ScriptDetails}. */
export interface ScriptDetailsProps {
  readonly content: ScriptFormContent;
  readonly send: (message: DetailsToExtensionMessage) => void;
}

/**
 * A form for a saved or a new script: its name, description, include ID, access key and type,
 * with Save and, for a saved script, Download and its source code.
 * @param props - What the host sent, and how to send messages back.
 * @returns The details page.
 */
export function ScriptDetails({ content, send }: ScriptDetailsProps): ReactElement {
  return (
    <main className="page">
      <LoadStateView
        state={content.load}
        noun="the script"
        onRetry={() => send({ type: "reloadScript" })}
      >
        {(data) => <ScriptEditor content={content} data={data} send={send} />}
      </LoadStateView>
    </main>
  );
}

/** Props for {@link ScriptEditor}. */
interface ScriptEditorProps extends ScriptDetailsProps {
  /** The values the form starts from. */
  readonly data: ScriptFormData;
}

/**
 * The loaded form.
 * @param props - The content, the loaded values and how to send messages.
 * @returns The header, the fields, the read-only information and a saved script's source.
 */
function ScriptEditor({ content, data, send }: ScriptEditorProps): ReactElement {
  const { primaryKey, saving, saveError } = content;
  const isNew = primaryKey === undefined;
  const [values, change] = useScriptEdits(data);
  const changed = isNew || !sameScriptForm(values, data.values);
  const problems = scriptFormProblems(values, data.values, isNew);
  const canSave = changed && problems.length === 0 && !saving;
  const save = (): void => {
    if (canSave) {
      send({ type: "saveScript", values });
    }
  };

  return (
    <>
      <PageHeader
        icon="file-code"
        kind={isNew ? "Script" : data.info.scriptType || "Script"}
        title={isNew ? "New script" : data.values.name}
        actions={
          <ScriptActions
            primaryKey={primaryKey}
            saving={saving}
            canSave={canSave}
            onSave={save}
            send={send}
          />
        }
      />
      {saveError !== undefined && (
        <ErrorMessage>Could not save the script: {saveError}</ErrorMessage>
      )}
      <ScriptFields
        values={values}
        isNew={isNew}
        includeIdRequired={requiresIncludeId(data.values, isNew)}
        disabled={saving}
        onChange={change}
      />
      {changed && problems.length > 0 && <Note role="note">{problems.join(" ")}</Note>}
      <ScriptInfoList info={data.info} primaryKey={primaryKey} />
      {!isNew && <ScriptSource source={data.info.source} />}
    </>
  );
}

/**
 * The form's current values: the user's edits, kept while the tab is hidden, or the loaded values
 * once the host has loaded or saved the script again since the edits were made.
 * @param data - The values the form starts from.
 * @returns The current values, and a function that changes some of them.
 */
function useScriptEdits(
  data: ScriptFormData,
): [ScriptFormValues, (change: Partial<ScriptFormValues>) => void] {
  const [edits, setEdits] = usePersistedState<ScriptFormEdits | null>(
    "scriptEdits",
    null,
    isScriptFormEditsOrNull,
  );
  const values = edits?.revision === data.revision ? edits.values : data.values;
  const change = (patch: Partial<ScriptFormValues>): void =>
    setEdits({ revision: data.revision, values: { ...values, ...patch } });
  return [values, change];
}

/** Props for {@link ScriptActions}. */
interface ScriptActionsProps {
  readonly primaryKey: number | undefined;
  readonly saving: boolean;
  readonly canSave: boolean;
  readonly onSave: () => void;
  readonly send: (message: DetailsToExtensionMessage) => void;
}

/**
 * The header buttons: Save, and Download for a saved script.
 * @param props - The script's primary key, the save state and the actions.
 * @returns The buttons.
 */
function ScriptActions({
  primaryKey,
  saving,
  canSave,
  onSave,
  send,
}: ScriptActionsProps): ReactElement {
  return (
    <div className="page-actions">
      <button type="button" className="button" disabled={!canSave} onClick={onSave}>
        <Codicon name={saving ? "loading" : "save"} spin={saving} /> Save
      </button>
      {primaryKey !== undefined && (
        <button
          type="button"
          className="button button-secondary"
          onClick={() => send({ type: "downloadScript", primaryKey })}
        >
          <Codicon name="cloud-download" /> Download
        </button>
      )}
    </div>
  );
}
