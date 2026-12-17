// @vitest-environment jsdom

import { expect, it } from "vitest";
import { syncScrolling } from "./scroll-sync";

it("ignores delayed scroll echoes after search moves the editor", () => {
  const editor = document.createElement("textarea");
  const preview = document.createElement("div");
  Object.defineProperty(editor, "scrollHeight", { value: 1000 });
  Object.defineProperty(preview, "scrollHeight", { value: 500 });
  syncScrolling(editor, preview);

  editor.scrollTop = 200;
  editor.dispatchEvent(new Event("scroll"));
  expect(preview.scrollTop).toBe(100);
  editor.scrollTop = 900;
  preview.dispatchEvent(new Event("scroll"));
  expect(editor.scrollTop).toBe(900);
  preview.scrollTop = 300;
  preview.dispatchEvent(new Event("scroll"));
  expect(editor.scrollTop).toBe(600);
});
