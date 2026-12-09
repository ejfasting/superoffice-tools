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
  let inString = false;
  const newline = (): string => `\n${INDENT.repeat(level)}`;

  for (let i = 0; i < text.length; i++) {
    const char = text.charAt(i);
    if (inString) {
      out += char;
      if (char === "\\") {
        out += text.charAt(++i);
      } else if (char === '"') {
        inString = false;
      }
      continue;
    }
    switch (char) {
      case '"':
        inString = true;
        out += char;
        break;
      case "{":
      case "[": {
        const next = nextNonSpace(text, i + 1);
        if (text.charAt(next) === CLOSING[char]) {
          out += char + CLOSING[char];
          i = next;
        } else {
          level++;
          out += char + newline();
        }
        break;
      }
      case "}":
      case "]":
        level--;
        out += newline() + char;
        break;
      case ",":
        out += char + newline();
        break;
      case ":":
        out += ": ";
        break;
      case " ":
      case "\t":
      case "\n":
      case "\r":
        break;
      default:
        out += char;
    }
  }
  return out;
}

function nextNonSpace(text: string, from: number): number {
  let i = from;
  while (i < text.length && /\s/.test(text.charAt(i))) {
    i++;
  }
  return i;
}
