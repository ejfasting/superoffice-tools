import type { ReactElement } from "react";
import { Codicon } from "./Codicon";

/** Props for {@link ActionButton}. */
export interface ActionButtonProps {
  /** Icon name, as for {@link Codicon}. */
  readonly icon: string;
  /** What the button does; its tooltip and accessible name. */
  readonly label: string;
  readonly onClick: () => void;
}

/**
 * A hover button on a list or tree row. It is left out of the Tab order, so the row using it must
 * offer the same action to keyboard users another way, such as a context menu entry.
 * @param props - The icon, the label and the click handler.
 * @returns The button.
 */
export function ActionButton({ icon, label, onClick }: ActionButtonProps): ReactElement {
  return (
    <button
      type="button"
      className="icon-button"
      title={label}
      aria-label={label}
      tabIndex={-1}
      onClick={(event) => {
        // The row itself reacts to clicks and keys; the button's own must not reach it.
        event.stopPropagation();
        onClick();
      }}
      onKeyDown={(event) => event.stopPropagation()}
    >
      <Codicon name={icon} />
    </button>
  );
}
