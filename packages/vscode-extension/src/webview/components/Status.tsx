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
 * An error, announced to screen readers as soon as it appears.
 * @param props - The message, and optionally actions such as Retry.
 * @returns The error block.
 */
export function ErrorMessage({
  children,
  actions,
}: {
  readonly children: ReactNode;
  readonly actions?: ReactNode;
}): ReactElement {
  return (
    <div className="status status-error" role="alert">
      <p>
        <Codicon name="error" /> {children}
      </p>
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
