import { act, renderHook } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import { deferred } from "@/test/deferred";
import * as imageFiles from "./imageFiles";
import { useSubmission } from "./useSubmission";

it("ignores an older file read and never restores a removed photo", async () => {
  const old = deferred<string>();
  const recent = deferred<string>();
  const removed = deferred<string>();
  vi.spyOn(imageFiles, "fileToDataUrl").mockReturnValueOnce(old.promise).mockReturnValueOnce(recent.promise).mockReturnValueOnce(removed.promise);
  const { result } = renderHook(useSubmission);
  const image = (name: string) => new File(["synthetic"], name, { type: "image/png" });
  act(() => { void result.current.handleImageSelection(image("old.png")); });
  act(() => { void result.current.handleImageSelection(image("recent.png")); });
  await act(async () => recent.resolve("data:image/png;base64,recent"));
  await act(async () => old.resolve("data:image/png;base64,old"));
  expect(result.current.form.image_name).toBe("recent.png");
  act(() => { void result.current.handleImageSelection(image("removed.png")); result.current.clearPhoto(); });
  await act(async () => removed.resolve("data:image/png;base64,removed"));
  expect(result.current.form.image_data_url).toBeNull();
  expect(result.current.form.image_name).toBe("");
});
