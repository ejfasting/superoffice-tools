import type { ReactElement, ReactNode } from "react";
import type { LoadState } from "../../shared/explorer/explorerData";
import { ErrorMessage, Loading } from "./Status";

/** Props for {@link LoadStateView}. */
export interface LoadStateViewProps<T> {
  readonly state: LoadState<T>;
  /** What is being loaded, for messages such as "Loading scripts...". */
  readonly noun: string;
  readonly onRetry: () => void;
  readonly children: (data: T) => ReactNode;
}

/**
 * Shows a loading, error or not-loaded message, or the loaded data.
 * @param props - The state, a label, a retry action and how to render the data.
 * @returns The element for the current state.
 */
export function LoadStateView<T>({
  state,
  noun,
  onRetry,
  children,
}: LoadStateViewProps<T>): ReactElement {
  switch (state.status) {
    case "loaded":
      return <>{children(state.data)}</>;
    case "loading":
      return <Loading>Loading {noun}...</Loading>;
    case "error":
      return (
        <ErrorMessage
          actions={
            <button type="button" className="button" onClick={onRetry}>
              Retry
            </button>
          }
        >
          Could not load {noun}: {state.message}
        </ErrorMessage>
      );
    case "idle":
      return (
        <div className="status">
          <p>No {noun} loaded.</p>
          <button type="button" className="button" onClick={onRetry}>
            Load {noun}
          </button>
        </div>
      );
  }
}
