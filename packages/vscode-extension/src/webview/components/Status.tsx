import type { ReactElement, ReactNode } from "react";
import { Codicon } from "./Codicon";

/**
 * A spinner with a message, announced to screen readers.
 * @param props - What is loading or happening, for example "Loading scripts...".
 * @returns The status line.
 */
export function Loading({ children }: { readonly children: ReactNode }): ReactElement {
  return (
    <p className="status" role="status">
      <Codicon name="loading" spin /> {children}
    </p>
  );
}

/**
 * A short message shown in place of content, such as "No scripts match.", with an optional icon.
 * @param props - The message, an optional codicon name, and `role="note"` for side remarks.
 * @returns The message line.
 */
export function Note({
  children,
  icon,
  role,
}: {
  readonly children: ReactNode;
  readonly icon?: string;
  readonly role?: "note";
}): ReactElement {
  return (
    <p className="status" role={role}>
      {icon !== undefined && (
        <>
          <Codicon name={icon} />{" "}
        </>
      )}
      {children}
    </p>
  );
}

/**
 * An error, announced to screen readers as soon as it appears.
 * @param props - The message, optionally a list of details below it, and optionally actions such
 * as Retry.
 * @returns The error block.
 */
export function ErrorMessage({
  children,
  details,
  actions,
}: {
  readonly children: ReactNode;
  readonly details?: readonly string[];
  readonly actions?: ReactNode;
}): ReactElement {
  return (
    <div className="status status-error" role="alert">
      <p>
        <Codicon name="error" /> {children}
      </p>
      {details !== undefined && (
        <ul>
          {details.map((detail, index) => (
            <li key={index}>{detail}</li>
          ))}
        </ul>
      )}
      {actions}
    </div>
  );
}

/**
 * Marks a label as required: a "*" on screen, "required" for screen readers.
 * @returns The mark.
 */
export function RequiredMark(): ReactElement {
  return (
    <>
      <span aria-hidden="true"> *</span>
      <span className="visually-hidden"> (required)</span>
    </>
  );
}
