import type { ReactElement, ReactNode } from "react";
import { Codicon } from "./Codicon";

/** Props for {@link PageHeader}. */
export interface PageHeaderProps {
  /** Codicon shown before `kind`. */
  readonly icon: string;
  /** What the page shows, for example "CRMScript". */
  readonly kind: string;
  readonly title: ReactNode;
  /** Buttons on the right. */
  readonly actions?: ReactNode;
  /** More text under the title. */
  readonly children?: ReactNode;
}

/**
 * The header of an editor-tab page: what it shows, its title, and optional actions and text.
 * @param props - The icon, kind, title, actions and text.
 * @returns The header element.
 */
export function PageHeader({
  icon,
  kind,
  title,
  actions,
  children,
}: PageHeaderProps): ReactElement {
  return (
    <header>
      <div className="page-header">
        <div>
          <p className="page-kind">
            <Codicon name={icon} /> {kind}
          </p>
          <h1>{title}</h1>
        </div>
        {actions}
      </div>
      {children}
    </header>
  );
}
