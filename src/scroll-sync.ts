function scrollRatio(element: HTMLElement): number {
  const scrollable = element.scrollHeight - element.clientHeight;
  return scrollable <= 0 ? 0 : element.scrollTop / scrollable;
}

export function syncScrolling(
  editor: HTMLTextAreaElement,
  preview: HTMLElement,
  shouldSync: () => boolean = () => true,
): void {
  // Ignore the reciprocal scroll event even if it arrives in a later frame.
  const applied = new WeakMap<HTMLElement, number>();
  function sync(source: HTMLElement, target: HTMLElement): void {
    const previous = applied.get(source);
    applied.delete(source);
    if (previous === source.scrollTop || !shouldSync()) return;

    const scrollable = Math.max(0, target.scrollHeight - target.clientHeight);
    target.scrollTop = scrollRatio(source) * scrollable;
    applied.set(target, target.scrollTop);
  }

  editor.addEventListener("scroll", () => sync(editor, preview), { passive: true });
  preview.addEventListener("scroll", () => sync(preview, editor), { passive: true });
}
