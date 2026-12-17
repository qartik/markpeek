import { describe, expect, it } from "vitest";
import { cleanWhitespace, navigate, replaceMatches, search } from "./find-replace";

describe("find and replace", () => {
  it("navigates in both directions including wrap and zero-width matches", () => {
    const { matches } = search("one two one", "one", false);
    expect(matches).toEqual([{ start: 0, end: 3 }, { start: 8, end: 11 }]);
    expect(navigate(matches, 4)).toBe(1);
    expect(navigate(matches, 11)).toBe(0);
    expect(navigate(matches, 0, true)).toBe(1);
    expect(navigate(matches, 8, true)).toBe(0);
    expect(search("end", "$", true).matches).toEqual([{ start: 3, end: 3 }]);
  });

  it("reports invalid patterns", () => {
    expect(search("text", "[", true)).toEqual({
      matches: [], error: "Invalid regular expression.",
    });
  });

  it("expands captures and maps both ends of the selection", () => {
    const value = "a1 b22 c333";
    const query = "([a-z])(\\d+)";
    const { matches } = search(value, query, true);
    expect(replaceMatches(value, query, "$2:$1", true, matches, matches[1])).toEqual({
      value: "1:a 22:b 333:c", start: 4, end: 8,
    });
  });

  it.each([
    ["a ab", "(?<letter>a)(b)?", "$<letter>:$<missing>:$2:$$:$&:$`:$'"],
    ["a ab", "(a)(b)?", "$0:$00:$01:$12:$20:$99:$<x$1>"],
    ["abcdefghijkl", "(a)(b)(c)(d)(e)(f)(g)(h)(i)(j)(k)(l)", "$12$11$10"],
    ["a1 b2", "(?<=([a-z]))(?=(\\d))", "$2$1"],
  ])("matches native replacement for %s with %s", (value, query, replacement) => {
    const { matches } = search(value, query, true);
    const result = replaceMatches(value, query, replacement, true, matches, matches[0]);
    expect(result.value).toBe(value.replace(new RegExp(query, "g"), replacement));
  });

  it("maps the final selection through dense regex replacements", () => {
    const value = "a1 ".repeat(20_000);
    const query = "(a)(1)";
    const { matches } = search(value, query, true);
    expect(replaceMatches(value, query, "$2:$1", true, matches, matches.at(-1)!)).toEqual({
      value: "1:a ".repeat(20_000), start: 79_996, end: 79_999,
    });
  });

  it("keeps literal dollars and maps the caret after earlier edits", () => {
    const { matches } = search("a a", "a", false);
    expect(replaceMatches("a a", "a", "$&$$", false, matches, { start: 3, end: 3 })).toEqual({
      value: "$&$$ $&$$", start: 9, end: 9,
    });
  });

  it("preserves the selected word while cleaning whitespace", () => {
    expect(cleanWhitespace("\n\nfirst  \n\n\n\nsecond\t\n\n", { start: 13, end: 19 })).toEqual({
      value: "first\n\nsecond", start: 7, end: 13,
    });
  });
});
