const INDENT = "  ";

const CLOSING: Readonly<Record<string, string>> = { "{": "}", "[": "]" };

/**
 * Indents JSON text with two spaces, like `JSON.stringify(value, null, 2)`, but without parsing
 * the values. Numbers, string escapes and duplicate keys stay exactly as written, so formatting
 * never changes the data (for example `9007199254740993`, which a JavaScript number would round).
 * @param text - Valid JSON. Check it with `JSON.parse` first; other text gives undefined output.
 * @returns The indented JSON.
 */
export function indentJson(text: string): string {
  let out = "";
  let level = 0;

  for (let i = 0; i < text.length; i++) {
    const char = text.charAt(i);
    if (char === '"') {
      const end = stringEnd(text, i);
      out += text.slice(i, end + 1);
      i = end;
    } else if (char === "{" || char === "[") {
      const next = nextNonSpace(text, i + 1);
      if (text.charAt(next) === CLOSING[char]) {
        out += char + CLOSING[char];
        i = next;
      } else {
        level++;
        out += char + newlineAt(level);
      }
    } else if (char === "}" || char === "]") {
      level--;
      out += newlineAt(level) + char;
    } else {
      out += separatorText(char, level);
    }
  }
  return out;
}

/**
 * Finds the closing quote of a JSON string, skipping escaped characters.
 * @param text - The JSON text.
 * @param start - The index of the opening quote.
 * @returns The index of the closing quote, or the last index when the string is not closed.
 */
function stringEnd(text: string, start: number): number {
  let i = start + 1;
  while (i < text.length) {
    const char = text.charAt(i);
    if (char === '"') {
      return i;
    }
    i += char === "\\" ? 2 : 1;
  }
  return text.length - 1;
}

/**
 * Gives the text to write for a character outside strings and brackets: a comma ends the line,
 * a colon gets a space after it, whitespace is dropped and anything else is kept.
 * @param char - The character.
 * @param level - The current nesting level.
 * @returns The text to write.
 */
function separatorText(char: string, level: number): string {
  switch (char) {
    case ",":
      return char + newlineAt(level);
    case ":":
      return ": ";
    case " ":
    case "\t":
    case "\n":
    case "\r":
      return "";
    default:
      return char;
  }
}

function newlineAt(level: number): string {
  return `\n${INDENT.repeat(level)}`;
}

function nextNonSpace(text: string, from: number): number {
  let i = from;
  while (i < text.length && /\s/.test(text.charAt(i))) {
    i++;
  }
  return i;
}
