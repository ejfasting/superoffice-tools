import type { IncludeHost, ExpandResult, IncludeSegment, IncludeDirective } from "./types.js";
export type { IncludeHost, ExpandResult, IncludeSegment, IncludeDirective };

interface Directive {
  name: string;
  start: number;
  end: number;
}

// A directive is a line holding only `#include "name"`, outside line comments, block comments
// and string literals. A block comment or string without a closing delimiter is not one.
// CRMScript matches keywords without regard to case, so `#Include` is a directive too.
function findDirectives(text: string): Directive[] {
  const directives: Directive[] = [];
  let i = 0;
  let atLineStart = true;
  while (i < text.length) {
    if (atLineStart) {
      atLineStart = false;
      const directive = parseDirectiveAtLineStart(text, i);
      if (directive) {
        directives.push(directive);
        i = directive.end;
        continue;
      }
    }

    const char = text[i];
    const next = text[i + 1];
    let skipTo = -1;
    if (char === "\n" || char === "\r") {
      atLineStart = true;
    } else if (char === "/" && next === "/") {
      skipTo = indexOfLineEnd(text, i);
    } else if (char === "/" && next === "*") {
      const close = text.indexOf("*/", i + 2);
      skipTo = close < 0 ? -1 : close + 2;
    } else if (char === '"' || char === "'") {
      const close = text.indexOf(char, i + 1);
      skipTo = close < 0 ? -1 : close + 1;
    }
    i = skipTo < 0 ? i + 1 : skipTo;
  }
  return directives;
}

function parseDirectiveAtLineStart(text: string, start: number): Directive | undefined {
  let i = start;
  while (text[i] === " " || text[i] === "\t") i++;
  if (text.slice(i, i + "#include".length).toLowerCase() !== "#include") return undefined;
  i += "#include".length;

  while (text[i] === " " || text[i] === "\t") i++;
  if (text[i] !== '"') return undefined;
  i++;
  const nameStart = i;

  while (i < text.length && text[i] !== '"' && text[i] !== "\r" && text[i] !== "\n") i++;
  if (text[i] !== '"' || i === nameStart) return undefined;
  const name = text.slice(nameStart, i);
  i++;

  while (text[i] === " " || text[i] === "\t") i++;
  if (text[i] === ";") i++;
  while (text[i] === " " || text[i] === "\t") i++;

  if (i < text.length && text[i] !== "\r" && text[i] !== "\n") return undefined;
  return { name, start, end: i };
}

function indexOfLineEnd(text: string, from: number): number {
  for (let i = from; i < text.length; i++) {
    if (text[i] === "\n" || text[i] === "\r") return i;
  }
  return text.length;
}

// Yields the location of each included script whose content is needed, and expects that content
// back through `next()`. `seen` holds the locations being expanded, to detect cycles.
function* expand(
  text: string,
  location: string,
  host: IncludeHost,
  seen: Set<string>,
): Generator<string, ExpandResult, string> {
  if (seen.has(location)) {
    throw new Error(`Circular #include detected involving ${location}`);
  }
  seen.add(location);

  const result: ExpandResult = { expanded: "", segments: [] };
  let lastIndex = 0;
  for (const directive of findDirectives(text)) {
    appendSource(result, text, location, lastIndex, directive.start);
    const targetLocation = host.resolveIncludeName(directive.name, location);
    if (!targetLocation) {
      throw new Error(`Cannot resolve include '${directive.name}' from ${location}`);
    }
    const includedText = yield targetLocation;
    const nested = yield* expand(includedText, targetLocation, host, new Set(seen));
    appendIncluded(result, nested, { location, start: directive.start, end: directive.end });
    lastIndex = directive.end;
  }
  appendSource(result, text, location, lastIndex, text.length);
  return result;
}

function appendSource(
  result: ExpandResult,
  text: string,
  location: string,
  start: number,
  end: number,
): void {
  const piece = text.slice(start, end);
  result.segments.push({
    generatedStart: result.expanded.length,
    generatedEnd: result.expanded.length + piece.length,
    sourceLocation: location,
    sourceStart: start,
  });
  result.expanded += piece;
}

// Replaces any directive recorded by a deeper level with this document's directive.
function appendIncluded(
  result: ExpandResult,
  nested: ExpandResult,
  includedVia: IncludeDirective,
): void {
  const offset = result.expanded.length;
  for (const segment of nested.segments) {
    result.segments.push({
      ...segment,
      generatedStart: segment.generatedStart + offset,
      generatedEnd: segment.generatedEnd + offset,
      includedVia,
    });
  }
  result.expanded += nested.expanded;
}

// Replaces every `#include` directive with the included script's text, recursively. Throws when
// scripts include each other in a cycle or an include name cannot be resolved.
export async function expandIncludes(
  text: string,
  location: string,
  host: IncludeHost,
): Promise<ExpandResult> {
  const gen = expand(text, location, host, new Set());
  let step = gen.next();
  while (!step.done) {
    step = gen.next(await host.readContent(step.value));
  }
  return step.value;
}

// The synchronous form of `expandIncludes`. Also throws when the host's `readContent` returns a
// Promise.
export function expandIncludesSync(
  text: string,
  location: string,
  host: IncludeHost,
): ExpandResult {
  const gen = expand(text, location, host, new Set());
  let step = gen.next();
  while (!step.done) {
    const content = host.readContent(step.value);
    if (typeof content !== "string") {
      throw new Error(
        `readContent('${step.value}') returned a Promise; use expandIncludes() for asynchronous hosts`,
      );
    }
    step = gen.next(content);
  }
  return step.value;
}

// An offset equal to the end of the last segment (the end of the document) returns the last
// segment.
export function findSegment(
  segments: IncludeSegment[],
  offset: number,
): IncludeSegment | undefined {
  let low = 0;
  let high = segments.length - 1;
  let candidate: IncludeSegment | undefined;
  while (low <= high) {
    const mid = (low + high) >>> 1;
    if (segments[mid].generatedStart <= offset) {
      candidate = segments[mid];
      low = mid + 1;
    } else {
      high = mid - 1;
    }
  }
  if (candidate && offset < candidate.generatedEnd) return candidate;
  const last = segments[segments.length - 1];
  return last && offset === last.generatedEnd ? last : undefined;
}

export function offsetToOriginal(
  segments: IncludeSegment[],
  offset: number,
): { location: string; offset: number } | undefined {
  const seg = findSegment(segments, offset);
  if (!seg) return undefined;
  return { location: seg.sourceLocation, offset: seg.sourceStart + (offset - seg.generatedStart) };
}
