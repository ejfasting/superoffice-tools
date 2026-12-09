import { useState } from "react";
import type { ReactElement } from "react";
import type { JsonValue } from "@ejfasting/webapi-spec";
import { localizeEncoded } from "../../shared/superoffice/encodedValue";
import { jsonChildren, jsonPreview } from "../../shared/webapiTester/responseFormat";
import { Codicon } from "../components/Codicon";

/** How many children of an array or object are rendered before a "Show more" button. */
const PAGE_SIZE = 100;

/**
 * A JSON value as a collapsible tree. Children are only rendered when their parent is opened,
 * and large arrays and objects are rendered in pages, so big responses stay responsive.
 * Every toggle is a button, so the tree works with Tab, Enter and Space.
 * @param props - The value to show.
 * @returns The tree element.
 */
export function JsonTree({ value }: { readonly value: JsonValue }): ReactElement {
  return (
    <div className="json-tree mono">
      <JsonNode name={undefined} value={value} defaultOpen />
    </div>
  );
}

interface JsonNodeProps {
  /** The property name or array index, or `undefined` for the root. */
  readonly name: string | undefined;
  readonly value: JsonValue;
  readonly defaultOpen: boolean;
}

function JsonNode({ name, value, defaultOpen }: JsonNodeProps): ReactElement {
  const [open, setOpen] = useState(defaultOpen);
  const [shown, setShown] = useState(PAGE_SIZE);
  const children = jsonChildren(value);
  const isContainer = value !== null && typeof value === "object";
  const label = name === undefined ? null : <span className="json-key">{name}: </span>;

  if (!isContainer) {
    return (
      <div className="json-row">
        <span className="json-twistie" />
        {label}
        <JsonScalar value={value} />
      </div>
    );
  }

  const brackets = Array.isArray(value) ? ["[", "]"] : ["{", "}"];
  return (
    <div>
      <button
        type="button"
        className="json-row json-toggle"
        aria-expanded={open}
        disabled={children.length === 0}
        onClick={() => setOpen(!open)}
      >
        <Codicon
          name={open ? "chevron-down" : "chevron-right"}
          className={children.length === 0 ? "json-twistie hidden" : "json-twistie"}
        />
        {label}
        <span className="json-punctuation">
          {open && children.length > 0 ? brackets[0] : jsonPreview(value)}
        </span>
      </button>
      {open && children.length > 0 && (
        <JsonChildren
          entries={children}
          shown={shown}
          onShowMore={() => setShown(shown + PAGE_SIZE)}
          closing={brackets[1]}
        />
      )}
    </div>
  );
}

/** Props for {@link JsonChildren}. */
interface JsonChildrenProps {
  /** The children, as property name or array index and value. */
  readonly entries: readonly (readonly [string, JsonValue])[];
  /** How many children to render. The parent keeps it, so paging survives closing the node. */
  readonly shown: number;
  readonly onShowMore: () => void;
  /** The closing bracket. */
  readonly closing: string;
}

/**
 * The children of an open array or object, in pages, and its closing bracket.
 * @param props - The children, how many to show, what "Show more" does and the closing bracket.
 * @returns The children element.
 */
function JsonChildren({ entries, shown, onShowMore, closing }: JsonChildrenProps): ReactElement {
  const remaining = entries.length - shown;
  return (
    <div className="json-children">
      {entries.slice(0, shown).map(([key, child]) => (
        <JsonNode key={key} name={key} value={child} defaultOpen={false} />
      ))}
      {remaining > 0 && (
        <button type="button" className="link-button" onClick={onShowMore}>
          Show {Math.min(PAGE_SIZE, remaining)} more of {remaining} remaining
        </button>
      )}
      <div className="json-punctuation json-close">{closing}</div>
    </div>
  );
}

function JsonScalar({ value }: { readonly value: JsonValue }): ReactElement {
  if (typeof value === "string") {
    // Archive values such as `[I:4]` get their decoded form as a tooltip.
    const decoded = localizeEncoded(value, navigator.language);
    return (
      <span className="json-string" title={decoded === value ? undefined : decoded}>
        {JSON.stringify(value)}
      </span>
    );
  }
  const kind = value === null ? "null" : typeof value;
  return <span className={`json-${kind}`}>{JSON.stringify(value)}</span>;
}
