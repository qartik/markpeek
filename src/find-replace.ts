export type Range = { start: number; end: number };

export function search(value: string, query: string, regex: boolean) {
  if (!query) return { matches: [], error: "Enter text to find." };
  const matches: Range[] = [];
  if (regex) {
    try {
      for (const match of value.matchAll(new RegExp(query, "g"))) {
        matches.push({ start: match.index!, end: match.index! + match[0].length });
      }
    } catch {
      return { matches, error: "Invalid regular expression." };
    }
  } else {
    let start = value.indexOf(query);
    while (start !== -1) {
      matches.push({ start, end: start + query.length });
      start = value.indexOf(query, start + query.length);
    }
  }
  return { matches, error: matches.length ? "" : "No matches found." };
}

export function navigate(matches: Range[], from: number, backwards = false) {
  const next = matches.findIndex(match => match.start >= from);
  const index = next < 0 ? matches.length : next;
  return backwards ? (index || matches.length) - 1 : index % matches.length;
}

type Edit = Range & { text: string };

function applyEdits(value: string, edits: Edit[], selection: Range) {
  function map(offset: number) {
    let delta = 0;
    for (const { start, end, text } of edits) {
      if (offset < start || (offset === start && start !== end)) break;
      if (offset < end) return start + delta + text.length;
      delta += text.length - (end - start);
    }
    return offset + delta;
  }

  const chunks = [];
  let cursor = 0;
  for (const { start, end, text } of edits) {
    chunks.push(value.slice(cursor, start), text);
    cursor = end;
  }
  chunks.push(value.slice(cursor));
  return { value: chunks.join(""), start: map(selection.start), end: map(selection.end) };
}

export function replaceMatches(
  value: string, query: string, replacement: string, regex: boolean,
  matches: Range[], selection: Range,
) {
  // Sticky matching preserves lookbehind, captures and JS replacement references.
  const matcher = regex && replacement.includes("$") ? new RegExp(query, "y") : null;
  const edits = matches.map(({ start, end }) => {
    let text = replacement;
    if (matcher) {
      matcher.lastIndex = start;
      const updated = value.replace(matcher, replacement);
      text = updated.slice(start, updated.length - (value.length - end));
    }
    return { start, end, text };
  });
  return applyEdits(value, edits, selection);
}

export function cleanWhitespace(value: string, selection: Range) {
  let result = { value, ...selection };
  for (const [pattern, text] of [[/[ \t]+$/gm, ""], [/^\n+|\n+$/g, ""], [/\n{3,}/g, "\n\n"]] as const) {
    const edits = Array.from(result.value.matchAll(pattern), match => ({
      start: match.index!, end: match.index! + match[0].length, text,
    }));
    result = applyEdits(result.value, edits, result);
  }
  return result;
}
