/** The parts of a keyboard event that a shortcut depends on. */
export interface KeyChord {
  readonly key: string;
  readonly ctrlKey: boolean;
  readonly metaKey: boolean;
}

/**
 * Checks whether a key press is the shortcut that sends a request: Ctrl+Enter, or Cmd+Enter on
 * macOS, as in VS Code's own REST and notebook editors.
 * @param chord - The key and the modifier keys held with it.
 * @returns `true` for Enter with Ctrl or Cmd.
 */
export function isSendShortcut(chord: KeyChord): boolean {
  return chord.key === "Enter" && (chord.ctrlKey || chord.metaKey);
}
