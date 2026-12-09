import { useEffect, useState } from "react";
import type { Dispatch, SetStateAction } from "react";
import { isRecord } from "../../shared/unknownValue";
import { vscode } from "./vscodeApi";

/** Everything a view keeps through `vscode.setState`, by key. */
type SavedState = Readonly<Record<string, unknown>>;

function savedState(): SavedState {
  const state: unknown = vscode.getState();
  return isRecord(state) ? state : {};
}

/**
 * `useState` that VS Code keeps while the view is hidden, so the view comes back as the user left
 * it. Values must survive JSON serialization, so store arrays rather than sets.
 * @param key - The value's key, unique within the view.
 * @param initial - The value to start with when nothing is saved, or a function that returns it.
 * @returns The value and its setter, like `useState`.
 */
export function usePersistedState<T>(
  key: string,
  initial: T | (() => T),
): [T, Dispatch<SetStateAction<T>>] {
  const [value, setValue] = useState<T>(() => {
    const saved = savedState()[key];
    if (saved !== undefined) {
      // Safe enough: only this hook writes the key, with a value of type T. A value saved by an
      // older version of the view is replaced as soon as the user changes it.
      return saved as T;
    }
    return initial instanceof Function ? initial() : initial;
  });

  useEffect(() => {
    vscode.setState({ ...savedState(), [key]: value });
  }, [key, value]);

  return [value, setValue];
}
