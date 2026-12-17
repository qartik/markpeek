import { cleanWhitespace, navigate, replaceMatches, search, type Range } from "./find-replace";
import type { EditorHistory } from "./history";

export function setupSearch(app: HTMLElement, editor: HTMLTextAreaElement, history: EditorHistory) {
  const panel = app.querySelector<HTMLElement>("[data-find-replace]")!;
  const find = panel.querySelector<HTMLInputElement>("[data-find-input]")!;
  const replace = panel.querySelector<HTMLInputElement>("[data-replace-input]")!;
  const regex = panel.querySelector<HTMLInputElement>("[data-regex-toggle]")!;
  const status = panel.querySelector<HTMLElement>("[data-find-status]")!;
  const mirror = app.querySelector<HTMLElement>("[data-highlight]")!;
  const selection = () => ({ start: editor.selectionStart, end: editor.selectionEnd });
  const lookup = (value = editor.value) => search(value, find.value, regex.checked);
  let active: Range | undefined;
  let stopped = false;
  let anchor = selection();

  const replaceButton = panel.querySelector<HTMLButtonElement>("[data-replace-next]")!;

  function reset() {
    replaceButton.disabled = false;
    active = undefined;
    stopped = false;
    anchor = selection();
    mirror.replaceChildren();
    status.textContent = "";
  }

  // Match the textarea's wrapping so inactive selections stay visible during search.
  function reveal(range: Range) {
    const mark = editor.ownerDocument.createElement("mark");
    mark.textContent = editor.value.slice(range.start, range.end);
    mirror.style.width = editor.clientWidth + "px";
    mirror.replaceChildren(editor.value.slice(0, range.start), mark, editor.value.slice(range.end) + "\n");
    const top = mark.offsetTop;
    if (top < editor.scrollTop || top + mark.offsetHeight > editor.scrollTop + editor.clientHeight) {
      editor.scrollTop = Math.max(0, top - editor.clientHeight / 3);
    }
    mirror.scrollTop = editor.scrollTop;
  }

  editor.addEventListener("scroll", () => { mirror.scrollTop = editor.scrollTop; });
  if (typeof ResizeObserver !== "undefined") {
    new ResizeObserver(() => { if (active) reveal(active); }).observe(editor);
  }
  editor.addEventListener("input", reset);
  function validate() {
    if (active && (active.start !== editor.selectionStart || active.end !== editor.selectionEnd)) reset();
    if (stopped && (anchor.start !== editor.selectionStart || anchor.end !== editor.selectionEnd)) reset();
  }
  editor.addEventListener("selectionchange", validate);

  function select(matches: Range[], index: number) {
    replaceButton.disabled = false;
    active = matches[index];
    stopped = false;
    editor.setSelectionRange(active.start, active.end);
    reveal(active);
    status.textContent = (index + 1) + " of " + matches.length;
  }

  function move(backwards = false, incremental = false) {
    validate();
    const { matches, error } = lookup();
    if (error) {
      stopped = false;
      replaceButton.disabled = false;
      active = undefined;
      mirror.replaceChildren();
      if (incremental) editor.setSelectionRange(anchor.start, anchor.end);
      status.textContent = error;
      return;
    }
    let from = backwards ? editor.selectionStart : editor.selectionEnd;
    if (active) from = active.start + Number(!backwards);
    if (incremental) from = anchor.start;
    select(matches, navigate(matches, from, backwards));
  }

  function open(replacing = false) {
    const selected = editor.value.slice(editor.selectionStart, editor.selectionEnd);
    const canSeed = selected.length > 0 && !selected.includes("\n");
    if (panel.hidden || (editor.ownerDocument.activeElement === editor && canSeed)) {
      reset();
      if (canSeed) find.value = selected;
      panel.hidden = false;
      if (find.value) move(false, true);
    }
    const field = replacing ? replace : find;
    field.focus();
    field.select();
  }

  function close() {
    panel.hidden = true;
    reset();
    editor.focus({ preventScroll: true });
  }

  function commit(value: string, range: Range) {
    history.captureSelection();
    const scroll = editor.scrollTop;
    editor.value = value;
    editor.setSelectionRange(range.start, range.end);
    editor.scrollTop = scroll;
    editor.dispatchEvent(new Event("input", { bubbles: true }));
  }

  function substitute(all: boolean) {
    validate();
    const { matches, error } = lookup();
    if (error) {
      status.textContent = error;
      return;
    }
    if (all) {
      const result = replaceMatches(editor.value, find.value, replace.value, regex.checked, matches, selection());
      commit(result.value, result);
      status.textContent = "Replaced " + matches.length + (matches.length === 1 ? " match." : " matches.");
      return;
    }
    if (stopped) return;
    const match = active ?? matches[navigate(matches, editor.selectionStart)];
    const result = replaceMatches(editor.value, find.value, replace.value, regex.checked, [match], match);
    const remaining = lookup(result.value).matches;
    const from = result.end + Number(match.start === match.end);
    const next = remaining.findIndex(item => item.start >= from);
    const caret = { start: result.end, end: result.end };
    commit(result.value, remaining[next] ?? caret);
    if (next >= 0) {
      select(remaining, next);
    } else {
      stopped = true;
      replaceButton.disabled = true;
      reveal(caret);
      mirror.replaceChildren();
      status.textContent = remaining.length ? "End of draft. Use Next to wrap." : "No matches remaining.";
    }
  }

  app.querySelector("[data-find-replace-open]")!.addEventListener("click", () => open());
  app.querySelector("[data-cleanup-whitespace]")!.addEventListener("click", cleanup);
  panel.addEventListener("mousedown", event => {
    if ((event.target as Element).closest("button")) event.preventDefault();
  });
  panel.querySelector("[data-find-close]")!.addEventListener("click", close);
  panel.querySelector("[data-find-next]")!.addEventListener("click", () => move());
  panel.querySelector("[data-find-prev]")!.addEventListener("click", () => move(true));
  replaceButton.addEventListener("click", () => substitute(false));
  panel.querySelector("[data-replace-all]")!.addEventListener("click", () => substitute(true));
  find.addEventListener("input", () => move(false, true));
  regex.addEventListener("change", () => move(false, true));

  function cleanup() {
    const result = cleanWhitespace(editor.value, selection());
    if (result.value !== editor.value) commit(result.value, result);
  }

  app.ownerDocument.addEventListener("keydown", event => {
    if (!app.isConnected) return;
    if (event.isComposing || app.dataset.viewMode === "preview-zen") return;
    if (event.metaKey || event.ctrlKey) {
      if (event.code === "KeyF" && !event.shiftKey) open(event.altKey);
      else if (event.code === "KeyG" && !event.altKey) {
        if (panel.hidden && !find.value) open();
        else {
          if (panel.hidden) {
            reset();
            panel.hidden = false;
          }
          move(event.shiftKey);
        }
      } else if (event.code === "KeyW" && event.altKey && event.target === editor) cleanup();
      else return;
    } else if (event.key === "Enter" && event.target === find) move(event.shiftKey);
    else if (event.key === "Enter" && event.target === replace) substitute(false);
    else return;
    event.preventDefault();
  });
  return { close, panel };
}
