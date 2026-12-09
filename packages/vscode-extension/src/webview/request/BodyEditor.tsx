import type { ReactElement } from "react";
import type { ApiBody } from "@ejfasting/webapi-spec";
import { bodyEditorRows, formatJson } from "../../shared/webapiTester/requestForm";
import { Codicon } from "../components/Codicon";
import { RequiredMark } from "../components/Status";

/** Props for {@link BodyEditor}. */
export interface BodyEditorProps {
  readonly body: ApiBody;
  readonly value: string;
  /** What Reset goes back to. */
  readonly initialValue: string;
  readonly onChange: (value: string) => void;
}

/**
 * A JSON text box for the request body, with Reset and Format buttons.
 * @param props - The body's description, its text and the change handler.
 * @returns The body section.
 */
export function BodyEditor({ body, value, initialValue, onChange }: BodyEditorProps): ReactElement {
  return (
    <section aria-labelledby="body-heading">
      <div className="section-heading">
        <h2 id="body-heading">
          Body
          {body.required && <RequiredMark />}
        </h2>
        <button
          type="button"
          className="button button-secondary"
          onClick={() => onChange(initialValue)}
        >
          <Codicon name="discard" /> Reset
        </button>
        <button
          type="button"
          className="button button-secondary"
          onClick={() => onChange(formatJson(value))}
        >
          <Codicon name="json" /> Format
        </button>
      </div>
      {body.description && (
        <p id="body-description" className="hint">
          {body.description}
        </p>
      )}
      <textarea
        className="body-editor mono"
        aria-labelledby="body-heading"
        aria-describedby={body.description ? "body-description" : undefined}
        aria-required={body.required}
        spellCheck={false}
        rows={bodyEditorRows(value)}
        value={value}
        onChange={(event) => onChange(event.target.value)}
      />
    </section>
  );
}
