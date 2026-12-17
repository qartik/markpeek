// @vitest-environment jsdom
// @vitest-environment-options {"url":"https://qartik.github.io/markpeek/"}

import { beforeEach, describe, expect, it, vi } from "vitest";
import { mountApp, shareDraft } from "./app";
import * as share from "./share";

describe("mountApp", () => {
  let writeText: ReturnType<typeof vi.fn>;
  let storage: Storage;

  beforeEach(() => {
    document.body.innerHTML = '<div id="app"></div>';
    window.location.hash = "";
    writeText = vi.fn().mockResolvedValue(undefined);
    const values = new Map<string, string>();
    storage = {
      getItem: vi.fn((key: string) => values.get(key) ?? null),
      setItem: vi.fn((key: string, value: string) => {
        values.set(key, value);
      }),
      removeItem: vi.fn((key: string) => {
        values.delete(key);
      }),
      clear: vi.fn(() => {
        values.clear();
      }),
      key: vi.fn((index: number) => Array.from(values.keys())[index] ?? null),
      get length() {
        return values.size;
      },
    };
    Object.defineProperty(window, "localStorage", {
      configurable: true,
      value: storage,
    });
    Object.defineProperty(Object.getPrototypeOf(window.navigator), "clipboard", {
      configurable: true,
      get: () => ({
        writeText,
      }),
    });
  });

  it("loads a shared URL into editor and preview", async () => {
    window.location.hash =
      "#/m/raw/IyBTaGFyZWQKCkhlbGxvIGZyb20gdGhlIGxpbmsu";

    await mountApp(document, window);

    const editor = document.querySelector<HTMLTextAreaElement>(
      ".markdown-previewer__editor",
    );
    const preview = document.querySelector<HTMLElement>(
      ".markdown-previewer__preview",
    );

    expect(editor?.value).toBe("# Shared\n\nHello from the link.");
    expect(preview?.textContent).toContain("Hello from the link.");
  });

  it("falls back to localStorage when there is no shared URL", async () => {
    storage.setItem("markpeek:draft", "Stored draft");

    await mountApp(document, window);

    const editor = document.querySelector<HTMLTextAreaElement>(
      ".markdown-previewer__editor",
    );

    expect(editor?.value).toBe("Stored draft");
  });

  it("copies a share URL for the current draft", async () => {
    vi.spyOn(share, "createShareUrl").mockResolvedValue({
      ok: true,
      url: "https://qartik.github.io/markpeek/#/m/raw/test-payload",
    });
    const status = document.createElement("p");
    const fakeWindow = {
      history: {
        replaceState: vi.fn(),
      },
      location: window.location,
      navigator: {
        clipboard: {
          writeText,
        },
      },
    } as unknown as Window;
    await shareDraft("# Shared by button", status, document, fakeWindow);

    expect(writeText).toHaveBeenCalledTimes(1);
    const copiedUrl = writeText.mock.calls[0][0] as string;
    expect(copiedUrl).toContain("#/m/");
    expect(decodeURIComponent(copiedUrl)).toContain("/markpeek/");
    expect(status.textContent).toBe("Shareable URL copied.");
  });

  it("clears share status after the draft changes", async () => {
    await mountApp(document, window);

    const status = document.querySelector<HTMLElement>("[data-share-status]")!;
    status.textContent = "Shareable URL copied.";
    status.dataset.tone = "success";

    const editor = document.querySelector<HTMLTextAreaElement>(
      ".markdown-previewer__editor",
    )!;
    editor.value = `${editor.value}\nupdated`;
    editor.dispatchEvent(new Event("input", { bubbles: true }));

    expect(status.textContent).toBe("");
    expect(status.dataset.tone).toBeUndefined();
  });

  it("clears the shared URL fragment after editing a shared draft", async () => {
    window.location.hash =
      "#/m/raw/IyBTaGFyZWQKCkhlbGxvIGZyb20gdGhlIGxpbmsu";

    await mountApp(document, window);

    const editor = document.querySelector<HTMLTextAreaElement>(
      ".markdown-previewer__editor",
    )!;
    editor.value = `${editor.value}\nchanged`;
    editor.dispatchEvent(new Event("input", { bubbles: true }));

    expect(window.location.hash).toBe("");
  });

  it("falls back safely when the shared payload is invalid", async () => {
    window.location.hash = "#/m/gz/definitely-not-valid";
    storage.setItem("markpeek:draft", "Stored draft");

    await mountApp(document, window);

    const editor = document.querySelector<HTMLTextAreaElement>(
      ".markdown-previewer__editor",
    );

    expect(editor?.value).toBe("Stored draft");
  });

  it("starts in split view mode", async () => {
    await mountApp(document, window);

    const app = document.querySelector<HTMLElement>("[data-view-mode]");

    expect(app?.dataset.viewMode).toBe("split");
  });

  it("toggles editor zen mode without clearing the draft", async () => {
    await mountApp(document, window);

    const app = document.querySelector<HTMLElement>("[data-view-mode]")!;
    const root = document.querySelector<HTMLElement>(".markdown-previewer")!;
    const editor = document.querySelector<HTMLTextAreaElement>(
      ".markdown-previewer__editor",
    )!;
    const button = document.querySelector<HTMLButtonElement>(
      "[data-view-toggle='editor-zen']",
    )!;

    editor.value = "Focused draft";
    editor.dispatchEvent(new Event("input", { bubbles: true }));
    button.click();

    expect(app.dataset.viewMode).toBe("editor-zen");
    expect(root.dataset.chromeHidden).toBe("true");
    expect(editor.value).toBe("Focused draft");
  });

  it("toggles preview zen mode without clearing the preview output", async () => {
    await mountApp(document, window);

    const app = document.querySelector<HTMLElement>("[data-view-mode]")!;
    const root = document.querySelector<HTMLElement>(".markdown-previewer")!;
    const editor = document.querySelector<HTMLTextAreaElement>(
      ".markdown-previewer__editor",
    )!;
    const preview = document.querySelector<HTMLElement>(
      ".markdown-previewer__preview",
    )!;
    const button = document.querySelector<HTMLButtonElement>(
      "[data-view-toggle='preview-zen']",
    )!;

    editor.value = "# Preview only";
    editor.dispatchEvent(new Event("input", { bubbles: true }));
    button.click();

    expect(app.dataset.viewMode).toBe("preview-zen");
    expect(root.dataset.chromeHidden).toBe("true");
    expect(preview.textContent).toContain("Preview only");
  });

  it("returns to split mode when escape is pressed in zen mode", async () => {
    await mountApp(document, window);

    const app = document.querySelector<HTMLElement>("[data-view-mode]")!;
    const button = document.querySelector<HTMLButtonElement>(
      "[data-view-toggle='preview-zen']",
    )!;

    button.click();
    document.dispatchEvent(
      new KeyboardEvent("keydown", { key: "Escape", bubbles: true }),
    );

    expect(app.dataset.viewMode).toBe("split");
  });

  it("shows only mode-changing controls for the current view", async () => {
    await mountApp(document, window);

    const editorZenButton = document.querySelector<HTMLButtonElement>(
      "[data-view-toggle='editor-zen']",
    )!;
    const previewZenButton = document.querySelector<HTMLButtonElement>(
      "[data-view-toggle='preview-zen']",
    )!;
    const splitFromEditor = document.querySelector<HTMLButtonElement>(
      "[data-view-toggle='split'][data-visible-in='editor-zen']",
    )!;
    const splitFromPreview = document.querySelector<HTMLButtonElement>(
      "[data-view-toggle='split'][data-visible-in='preview-zen']",
    )!;

    expect(editorZenButton.hidden).toBe(false);
    expect(previewZenButton.hidden).toBe(false);
    expect(splitFromEditor.hidden).toBe(true);
    expect(splitFromPreview.hidden).toBe(true);

    editorZenButton.click();

    expect(editorZenButton.hidden).toBe(true);
    expect(splitFromEditor.hidden).toBe(false);

    splitFromEditor.click();
    previewZenButton.click();

    expect(previewZenButton.hidden).toBe(true);
    expect(splitFromPreview.hidden).toBe(false);
  });

  it("keeps highlighted code blocks available in preview zen mode", async () => {
    await mountApp(document, window);

    const editor = document.querySelector<HTMLTextAreaElement>(
      ".markdown-previewer__editor",
    )!;
    const preview = document.querySelector<HTMLElement>(
      ".markdown-previewer__preview",
    )!;
    const button = document.querySelector<HTMLButtonElement>(
      "[data-view-toggle='preview-zen']",
    )!;

    editor.value = '```js\nconsole.log("zen");\n```';
    editor.dispatchEvent(new Event("input", { bubbles: true }));
    button.click();

    expect(preview.querySelector("pre code.hljs")).not.toBeNull();
  });

  it("does not throw when scrolling while a pane is hidden in zen mode", async () => {
    await mountApp(document, window);

    const button = document.querySelector<HTMLButtonElement>(
      "[data-view-toggle='editor-zen']",
    )!;
    const editor = document.querySelector<HTMLTextAreaElement>(
      ".markdown-previewer__editor",
    )!;
    const preview = document.querySelector<HTMLElement>(
      ".markdown-previewer__preview",
    )!;

    button.click();

    expect(() => {
      editor.dispatchEvent(new Event("scroll"));
      preview.dispatchEvent(new Event("scroll"));
    }).not.toThrow();
  });

  it("opens find and replace from the toolbar and seeds find with the selection", async () => {
    await mountApp(document, window);

    const editor = document.querySelector<HTMLTextAreaElement>(
      ".markdown-previewer__editor",
    )!;
    const panel = document.querySelector<HTMLElement>("[data-find-replace]")!;
    const find = document.querySelector<HTMLInputElement>("[data-find-input]")!;

    editor.value = "Selected text";
    editor.setSelectionRange(0, 8);
    document.querySelector<HTMLButtonElement>("[data-find-replace-open]")!.click();

    expect(panel.hidden).toBe(false);
    expect(find.value).toBe("Selected");
  });

  it("reseeds an open search from the editor but preserves the query between fields", async () => {
    const { editor, status } = await setupReplace("one two two", "one", "X");
    const find = document.querySelector<HTMLInputElement>("[data-find-input]")!;
    const shortcut = (altKey = false) => document.activeElement!.dispatchEvent(
      new KeyboardEvent("keydown", { code: "KeyF", metaKey: true, altKey, bubbles: true }),
    );
    editor.focus();
    editor.setSelectionRange(8, 11);
    shortcut();
    expect(find.value).toBe("two");
    expect(status.textContent).toBe("2 of 2");

    find.value = "tw.";
    document.querySelector<HTMLInputElement>("[data-regex-toggle]")!.click();
    shortcut(true);
    expect(document.activeElement).toBe(document.querySelector("[data-replace-input]"));
    shortcut();
    expect(document.activeElement).toBe(find);
    expect(find.value).toBe("tw.");
  });

  it("finds, replaces, and closes the panel with keyboard controls", async () => {
    await mountApp(document, window);

    const editor = document.querySelector<HTMLTextAreaElement>(
      ".markdown-previewer__editor",
    )!;
    editor.value = "one two one";
    editor.dispatchEvent(new Event("input", { bubbles: true }));
    editor.dispatchEvent(
      new KeyboardEvent("keydown", { code: "KeyF", metaKey: true, bubbles: true }),
    );

    const find = document.querySelector<HTMLInputElement>("[data-find-input]")!;
    const replacement = document.querySelector<HTMLInputElement>("[data-replace-input]")!;
    find.value = "one";
    find.dispatchEvent(new Event("input", { bubbles: true }));
    replacement.value = "1";
    document.querySelector<HTMLButtonElement>("[data-find-next]")!.click();

    expect(editor.value.slice(editor.selectionStart, editor.selectionEnd)).toBe("one");

    editor.dispatchEvent(
      new KeyboardEvent("keydown", {
        code: "KeyF",
        metaKey: true,
        altKey: true,
        bubbles: true,
      }),
    );
    document.querySelector<HTMLButtonElement>("[data-replace-all]")!.click();
    expect(editor.value).toBe("1 two 1");

    document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
    expect(document.querySelector<HTMLElement>("[data-find-replace]")!.hidden).toBe(true);
  });

  it("searches again after the draft changes before replacing", async () => {
    await mountApp(document, window);

    const editor = document.querySelector<HTMLTextAreaElement>(
      ".markdown-previewer__editor",
    )!;
    document.querySelector<HTMLButtonElement>("[data-find-replace-open]")!.click();
    const find = document.querySelector<HTMLInputElement>("[data-find-input]")!;
    const replacement = document.querySelector<HTMLInputElement>("[data-replace-input]")!;
    find.value = "one";
    find.dispatchEvent(new Event("input", { bubbles: true }));
    replacement.value = "x";
    editor.value = "one";
    editor.dispatchEvent(new Event("input", { bubbles: true }));
    document.querySelector<HTMLButtonElement>("[data-find-next]")!.click();

    editor.value = "prefix one";
    editor.dispatchEvent(new Event("input", { bubbles: true }));
    document.querySelector<HTMLButtonElement>("[data-replace-next]")!.click();

    expect(editor.value).toBe("prefix x");
  });

  async function setupReplace(value: string, query: string, replacement: string, regex = false) {
    await mountApp(document, window);
    const editor = document.querySelector<HTMLTextAreaElement>(".markdown-previewer__editor")!;
    editor.value = value;
    editor.setSelectionRange(0, 0);
    editor.dispatchEvent(new Event("input", { bubbles: true }));
    document.querySelector<HTMLButtonElement>("[data-find-replace-open]")!.click();
    const find = document.querySelector<HTMLInputElement>("[data-find-input]")!;
    find.value = query;
    find.dispatchEvent(new Event("input", { bubbles: true }));
    document.querySelector<HTMLInputElement>("[data-replace-input]")!.value = replacement;
    const toggle = document.querySelector<HTMLInputElement>("[data-regex-toggle]")!;
    toggle.checked = regex;
    toggle.dispatchEvent(new Event("change"));
    return {
      editor,
      replace: document.querySelector<HTMLButtonElement>("[data-replace-next]")!,
      status: document.querySelector<HTMLElement>("[data-find-status]")!,
    };
  }

  it("replaces and advances on the first and subsequent clicks, then supports undo", async () => {
    const { editor, replace, status } = await setupReplace("one one one", "one", "1");
    replace.click();
    expect(editor.value).toBe("1 one one");
    expect([editor.selectionStart, editor.selectionEnd]).toEqual([2, 5]);
    expect(document.activeElement).toBe(document.querySelector("[data-find-input]"));
    expect(status.textContent).toBe("1 of 2");
    replace.click();
    expect(editor.value).toBe("1 1 one");
    expect([editor.selectionStart, editor.selectionEnd]).toEqual([4, 7]);
    editor.dispatchEvent(new KeyboardEvent("keydown", { key: "z", metaKey: true, bubbles: true }));
    expect(editor.value).toBe("1 one one");
  });

  it("keeps keyboard focus, counts matches and restores the final selection on redo", async () => {
    const { editor, status } = await setupReplace("one one", "one", "X");
    const key = (options: KeyboardEventInit) =>
      document.activeElement!.dispatchEvent(new KeyboardEvent("keydown", { bubbles: true, ...options }));
    expect(status.textContent).toBe("1 of 2");
    key({ key: "Enter", shiftKey: true });
    expect(status.textContent).toBe("2 of 2");
    key({ code: "KeyG", metaKey: true });
    expect(editor.selectionStart).toBe(0);
    key({ code: "KeyF", metaKey: true, altKey: true });
    expect(document.activeElement).toBe(document.querySelector("[data-replace-input]"));
    key({ key: "Enter" });
    expect(editor.value).toBe("X one");
    expect(document.activeElement).toBe(document.querySelector("[data-replace-input]"));
    key({ key: "Escape" });
    expect(document.activeElement).toBe(editor);
    key({ key: "z", metaKey: true });
    expect([editor.selectionStart, editor.selectionEnd]).toEqual([0, 3]);
    key({ key: "z", metaKey: true, shiftKey: true });
    expect([editor.selectionStart, editor.selectionEnd]).toEqual([2, 5]);
  });

  it("invalidates a match when the caret moves", async () => {
    const { editor, replace } = await setupReplace("one one", "one", "X");
    editor.setSelectionRange(4, 4);
    replace.click();
    expect(editor.value).toBe("one X");
  });

  it("replaces the active last match and waits for explicit navigation", async () => {
    const { editor, replace, status } = await setupReplace("one one", "one", "1");
    editor.setSelectionRange(4, 4);
    document.querySelector<HTMLButtonElement>("[data-find-next]")!.click();
    replace.click();
    expect(editor.value).toBe("one 1");
    expect([editor.selectionStart, editor.selectionEnd]).toEqual([5, 5]);
    expect(status.textContent).toBe("End of draft. Use Next to wrap.");
  });

  it.each([
    ["longer", "one one", "one", "lengthened", false, "lengthened one", 11, 14],
    ["shorter", "one one", "one", "x", false, "x one", 2, 5],
    ["empty", "oneone", "one", "", false, "one", 0, 3],
    ["unchanged", "one one", "one", "one", false, "one one", 4, 7],
    ["captures", "a1 b2", "([a-z])(\\d)", "$2$1", true, "1a b2", 3, 5],
    ["zero-length insertion", "aa", "(?=a)", "x", true, "xaa", 2, 2],
    ["zero-length unchanged", "aa", "(?=a)", "", true, "aa", 1, 1],
    ["EOF insertion", "a", "$", "x", true, "ax", 2, 2],
  ])("advances correctly for %s replacements", async (_label, value, query, replacement, regex, expected, start, end) => {
    const { editor, replace } = await setupReplace(value, query, replacement, regex);
    replace.click();
    expect(editor.value).toBe(expected);
    expect([editor.selectionStart, editor.selectionEnd]).toEqual([start, end]);
    expect(document.activeElement).toBe(document.querySelector("[data-find-input]"));
  });

  it("can select replacement text again after wrapping", async () => {
    const { editor, replace, status } = await setupReplace("one", "one", "one");
    replace.click();
    expect([editor.selectionStart, editor.selectionEnd]).toEqual([3, 3]);
    replace.click();
    expect(editor.selectionStart).toBe(3);
    document.querySelector<HTMLButtonElement>("[data-find-next]")!.click();
    expect([editor.selectionStart, editor.selectionEnd]).toEqual([0, 3]);
    expect(status.textContent).toBe("1 of 1");
  });

  it("leaves the cursor at the replacement end when no matches remain", async () => {
    const { editor, replace, status } = await setupReplace("one", "one", "zero");
    replace.click();
    expect(editor.value).toBe("zero");
    expect([editor.selectionStart, editor.selectionEnd]).toEqual([4, 4]);
    expect(document.activeElement).toBe(document.querySelector("[data-find-input]"));
    expect(status.textContent).toBe("No matches remaining.");
  });

  it.each([
    ["[", true, "Invalid regular expression."],
    ["", false, "Enter text to find."],
    ["missing", false, "No matches found."],
  ])("does not replace for query %s", async (query, regex, message) => {
    const { editor, replace, status } = await setupReplace("one", query, "x", regex);
    replace.click();
    expect(editor.value).toBe("one");
    expect(status.textContent).toBe(message);
  });

  it("cleans whitespace through its shortcut and keeps the edit undoable", async () => {
    await mountApp(document, window);

    const editor = document.querySelector<HTMLTextAreaElement>(
      ".markdown-previewer__editor",
    )!;
    editor.value = "\n\nfirst  \n\n\nsecond\t\n";
    editor.dispatchEvent(new Event("input", { bubbles: true }));
    editor.dispatchEvent(
      new KeyboardEvent("keydown", {
        code: "KeyW",
        metaKey: true,
        altKey: true,
        bubbles: true,
      }),
    );

    expect(editor.value).toBe("first\n\nsecond");
    expect(document.querySelector(".markdown-previewer__preview")?.textContent).toContain(
      "second",
    );

    editor.dispatchEvent(
      new KeyboardEvent("keydown", { key: "z", metaKey: true, bubbles: true }),
    );
    expect(editor.value).toBe("\n\nfirst  \n\n\nsecond\t\n");
  });
});
