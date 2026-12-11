import type { ReactElement } from "react";
import { SCRIPT_TYPES } from "../../shared/scriptDetails/scriptForm";
import type { ScriptFormInfo, ScriptFormValues } from "../../shared/scriptDetails/scriptForm";
import { RequiredMark } from "../components/Status";

/** Props for {@link ScriptFields}. */
export interface ScriptFieldsProps {
  readonly values: ScriptFormValues;
  /** Whether the script is not saved yet; only a new script chooses its type. */
  readonly isNew: boolean;
  /** Whether the include ID may not be left empty; see `requiresIncludeId`. */
  readonly includeIdRequired: boolean;
  /** Turns the inputs off, while a save runs, so no edit is made that the save would drop. */
  readonly disabled: boolean;
  readonly onChange: (change: Partial<ScriptFormValues>) => void;
}

/**
 * The script form's inputs. An empty required field is marked invalid, which outlines it.
 * @param props - The values, which fields apply and are required, and what to do on a change.
 * @returns The labelled inputs.
 */
export function ScriptFields({
  values,
  isNew,
  includeIdRequired,
  disabled,
  onChange,
}: ScriptFieldsProps): ReactElement {
  return (
    <fieldset className="form-fields" disabled={disabled}>
      <label htmlFor="script-name">
        Name
        <RequiredMark />
      </label>
      <input
        id="script-name"
        className="input"
        value={values.name}
        required
        aria-invalid={values.name.trim() === ""}
        onChange={(event) => onChange({ name: event.target.value })}
      />
      <label htmlFor="script-description">Description</label>
      <textarea
        id="script-description"
        className="input"
        rows={3}
        value={values.description}
        onChange={(event) => onChange({ description: event.target.value })}
      />
      <ScriptKeyFields values={values} includeIdRequired={includeIdRequired} onChange={onChange} />
      {isNew && <ScriptTypeField value={values.scriptType} onChange={onChange} />}
    </fieldset>
  );
}

/** Props for {@link ScriptKeyFields}. */
interface ScriptKeyFieldsProps {
  readonly values: ScriptFormValues;
  readonly includeIdRequired: boolean;
  readonly onChange: (change: Partial<ScriptFormValues>) => void;
}

/**
 * The include ID and the access key, the names other scripts and the customer pages use for the
 * script.
 * @param props - The values, whether the include ID is required, and what to do on a change.
 * @returns The labels and the inputs.
 */
function ScriptKeyFields({
  values,
  includeIdRequired,
  onChange,
}: ScriptKeyFieldsProps): ReactElement {
  return (
    <>
      <label htmlFor="script-include-id">
        Include ID
        {includeIdRequired && <RequiredMark />}
      </label>
      <input
        id="script-include-id"
        className="input mono"
        value={values.includeId}
        required={includeIdRequired}
        aria-invalid={includeIdRequired && values.includeId.trim() === ""}
        onChange={(event) => onChange({ includeId: event.target.value })}
      />
      <label htmlFor="script-access-key">Access key</label>
      <input
        id="script-access-key"
        className="input mono"
        value={values.accessKey}
        onChange={(event) => onChange({ accessKey: event.target.value })}
      />
    </>
  );
}

/** Props for {@link ScriptTypeField}. */
interface ScriptTypeFieldProps {
  readonly value: string;
  readonly onChange: (change: Partial<ScriptFormValues>) => void;
}

/**
 * The script type of a new script. A type the form does not offer, such as `Unknown`, shows as a
 * choice to make.
 * @param props - The type, and what to do on a change.
 * @returns The label and the select.
 */
function ScriptTypeField({ value, onChange }: ScriptTypeFieldProps): ReactElement {
  return (
    <>
      <label htmlFor="script-type">
        Type
        <RequiredMark />
      </label>
      <select
        id="script-type"
        className="input"
        value={value}
        required
        aria-invalid={!SCRIPT_TYPES.includes(value)}
        onChange={(event) => onChange({ scriptType: event.target.value })}
      >
        {!SCRIPT_TYPES.includes(value) && (
          <option value={value} disabled>
            Choose a type
          </option>
        )}
        {SCRIPT_TYPES.map((type) => (
          <option key={type} value={type}>
            {type}
          </option>
        ))}
      </select>
    </>
  );
}

/** Props for {@link ScriptInfoList}. */
export interface ScriptInfoListProps {
  readonly info: ScriptFormInfo;
  /** The script's primary key, or `undefined` for a new script. */
  readonly primaryKey: number | undefined;
}

/**
 * What the form shows but does not edit: the folder, and for a saved script its IDs, type and
 * dates. The type is shown here because a saved script's type cannot be changed.
 * @param props - The information and the primary key.
 * @returns The information section.
 */
export function ScriptInfoList({ info, primaryKey }: ScriptInfoListProps): ReactElement {
  const rows: [string, string][] = [["Folder", info.folderPath]];
  if (primaryKey !== undefined) {
    rows.push(
      ["Script ID", String(primaryKey)],
      ["Type", info.scriptType],
      ["Unique identifier", info.uniqueIdentifier],
      ["Registered", localDate(info.registered)],
      ["Updated", localDate(info.updated)],
    );
  }
  return (
    <section aria-labelledby="info-heading">
      <h2 id="info-heading">Information</h2>
      <dl className="properties">
        {rows.map(([label, value]) => (
          <div key={label} className="property">
            <dt>{label}</dt>
            <dd>{value || "—"}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}

/**
 * Shows an ISO date in the user's locale.
 * @param iso - The date, or `undefined`.
 * @returns The local date and time, or empty text when there is none.
 */
function localDate(iso: string | undefined): string {
  return iso === undefined ? "" : new Date(iso).toLocaleString(navigator.language);
}

/** Props for {@link ScriptSource}. */
export interface ScriptSourceProps {
  readonly source: string;
}

/**
 * The script's source code, read-only. Opening the script shows it in the editor.
 * @param props - The source code.
 * @returns The source section.
 */
export function ScriptSource({ source }: ScriptSourceProps): ReactElement {
  return (
    <section aria-labelledby="source-heading">
      <h2 id="source-heading">Source</h2>
      {source === "" ? (
        <p className="script-source-empty">The script has no source code.</p>
      ) : (
        // Focusable so keyboard users can scroll it.
        <pre className="script-source" tabIndex={0}>
          <code>{source}</code>
        </pre>
      )}
    </section>
  );
}
