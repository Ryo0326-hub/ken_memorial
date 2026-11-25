import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { expect, it, vi } from "vitest";
import { AdminAiPanel } from "./AdminAiPanel";
import type { FeedbackDto, PersonaProfileDto } from "@/features/admin/types";
import { jsonResponse, mockApi } from "../test/api";

const persona: PersonaProfileDto = {
  id: "profile-1", version: 1, status: "draft", profile: { values: ["Synthetic value"] },
  change_note: "Synthetic draft", created_by: "Test admin", activated_by: null,
  created_at: "2024-01-01T12:00:00Z", updated_at: "2024-01-01T12:00:00Z", activated_at: null,
};
const feedback: FeedbackDto = {
  id: "feedback-1", request_id: "request-1", rating: "inaccurate", comment: "Synthetic feedback",
  reported_exchange: null, source_tribute_ids: [], persona_version: 1, generation_model: "synthetic-model",
  created_at: "2024-01-01T12:00:00Z", reviewed_at: null, resolution_notes: null,
};

it("preserves draft creation, edits, explicit activation and feedback review contracts", async () => {
  let profiles = [persona];
  let queueItem = feedback;
  const onUnauthorized = vi.fn();
  vi.spyOn(window, "confirm").mockReturnValue(true);
  vi.spyOn(window, "prompt").mockReturnValue("Synthetic resolution");
  mockApi((url, init) => {
    expect(new Headers(init.headers).get("authorization")).toBe("Bearer synthetic-admin-token");
    if (url.pathname === "/api/admin/ai/personas") {
      if (init.method === "POST") {
        expect(JSON.parse(String(init.body))).toEqual({ profile: persona.profile, change_note: "Draft based on version 1" });
        const created = { ...persona, id: "profile-2", version: 2, change_note: "Draft based on version 1" };
        profiles = [...profiles, created];
        return jsonResponse(created, 201);
      }
      return jsonResponse(profiles);
    }
    if (url.pathname === "/api/admin/ai/personas/profile-2" && init.method === "PATCH") {
      expect(JSON.parse(String(init.body))).toEqual({ profile: persona.profile, change_note: "Revised synthetic note" });
      profiles = profiles.map(item => item.id === "profile-2" ? { ...item, change_note: "Revised synthetic note" } : item);
      return jsonResponse(profiles[1]);
    }
    if (url.pathname === "/api/admin/ai/personas/profile-2/activate" && init.method === "POST") {
      expect(init.body).toBeUndefined();
      profiles = profiles.map(item => item.id === "profile-2" ? { ...item, status: "active" } : item);
      return jsonResponse(profiles[1]);
    }
    if (url.pathname === "/api/admin/ai/feedback") return jsonResponse([queueItem]);
    if (url.pathname === "/api/admin/ai/feedback/feedback-1" && init.method === "PATCH") {
      expect(JSON.parse(String(init.body))).toEqual({ reviewed: true, resolution_notes: "Synthetic resolution" });
      queueItem = { ...queueItem, reviewed_at: "2024-01-02T12:00:00Z", resolution_notes: "Synthetic resolution" };
      return jsonResponse(queueItem);
    }
  });
  const user = userEvent.setup();
  render(<AdminAiPanel token="synthetic-admin-token" onUnauthorized={onUnauthorized} />);
  await screen.findByDisplayValue("Synthetic draft");
  await user.click(screen.getByRole("button", { name: "New draft from selected profile" }));
  expect(await screen.findByText("Created draft version 2.")).toBeVisible();
  const changeNote = screen.getByLabelText("Change note");
  await user.clear(changeNote);
  await user.type(changeNote, "Revised synthetic note");
  await user.click(screen.getByRole("button", { name: "Save draft" }));
  expect(await screen.findByText("Draft saved. Public guide behavior has not changed.")).toBeVisible();
  await user.click(await screen.findByRole("button", { name: "Activate version" }));
  expect(window.confirm).toHaveBeenCalledWith(expect.stringContaining("version 2"));
  expect(await screen.findByText("Ken Profile version 2 is active.")).toBeVisible();
  await user.click(screen.getByRole("button", { name: "Mark reviewed" }));
  expect(await screen.findByText("reviewed")).toBeVisible();
  expect(onUnauthorized).not.toHaveBeenCalled();
});

it("surfaces activation network failures in the existing error area", async () => {
  vi.spyOn(window, "confirm").mockReturnValue(true);
  mockApi((url) => {
    if (url.pathname === "/api/admin/ai/personas") return jsonResponse([persona]);
    if (url.pathname === "/api/admin/ai/feedback") return jsonResponse([]);
    if (url.pathname === "/api/admin/ai/personas/profile-1/activate") throw new TypeError("Synthetic network failure");
  });
  const user = userEvent.setup();
  render(<AdminAiPanel token="synthetic-admin-token" onUnauthorized={vi.fn()} />);
  await user.click(await screen.findByRole("button", { name: "Activate version" }));
  expect(await screen.findByText("Synthetic network failure")).toBeVisible();
});
