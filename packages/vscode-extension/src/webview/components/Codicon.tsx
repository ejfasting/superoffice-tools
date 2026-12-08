import type { ReactElement } from "react";

/** Props for {@link Codicon}. */
export interface CodiconProps {
  /** Icon name from https://microsoft.github.io/vscode-codicons/dist/codicon.html, without the `codicon-` prefix. */
  readonly name: string;
  readonly spin?: boolean;
  readonly className?: string;
}

/**
 * A VS Code product icon.
 * @param props - The icon name and options.
 * @returns The icon element, hidden from screen readers.
 */
export function Codicon({ name, spin = false, className = "" }: CodiconProps): ReactElement {
  const classes = ["codicon", `codicon-${name}`, spin ? "codicon-modifier-spin" : "", className];
  return <span className={classes.filter(Boolean).join(" ")} aria-hidden="true" />;
}
