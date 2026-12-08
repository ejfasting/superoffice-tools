import type { ReactElement } from "react";

/**
 * An HTTP method, coloured by what it does (read, create, change or delete).
 * @param props - The method, in any case.
 * @returns The badge element.
 */
export function MethodBadge({ method }: { readonly method: string }): ReactElement {
  const upper = method.toUpperCase();
  return <span className={`method method-${upper.toLowerCase()}`}>{upper}</span>;
}
