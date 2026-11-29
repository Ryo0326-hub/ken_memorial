import { expect, it } from "vitest";
import type { AdminTributeDto, PublicTributeDto } from "./types";
import { normalizeTributePayload, toWallTribute } from "./adapters";
import { publicTribute } from "../../test/api";

it.each(["birthday", "yearly_letter"] as const)("normalizes legacy type %s at ingress", type => {
  const dto = normalizeTributePayload({ ...publicTribute(), type, paper_theme: undefined, decorations: undefined, has_image: undefined });
  expect(dto.type).toBe("message");
  expect(dto.paper_theme).toBe("plain");
  expect(dto.decorations).toEqual([]);
  expect(dto.has_image).toBe(false);
});

it("preserves a memory recollection's canonical type and decorations while applying wall styling", () => {
  const dto: PublicTributeDto = {
    ...publicTribute(), type: "memory_recollection", sticky_note_color: "blossom", pen_style: "gel",
    paper_theme: "wildflower_corners", decorations: [{ instance_id: "synthetic", asset: "daisy", x: 0.5, y: 0.5, scale: 1, rotation: 0 }],
  };
  const wall = toWallTribute(dto);
  expect(wall).toMatchObject({ type: "memory_recollection", sticky_note_color: "lavender", pen_style: "classic" });
  expect(wall.decorations).toEqual(dto.decorations);
  expect(dto.sticky_note_color).toBe("blossom");
  expect(dto.pen_style).toBe("gel");
  expect(toWallTribute(dto, { sticky_note_color: "sky", pen_style: "marker" })).toMatchObject({ sticky_note_color: "sky", pen_style: "marker" });
});

it("uses current fallback styling for sunshine and leaves the canonical DTO intact", () => {
  const dto: PublicTributeDto = { ...publicTribute(), sticky_note_color: "sunshine" };
  expect(toWallTribute(dto).sticky_note_color).toBe("mint");
  expect(dto.sticky_note_color).toBe("sunshine");
});

// Compile-time boundary: the public DTO must never acquire admin-only fields.
function checkPrivacyBoundary(publicDto: PublicTributeDto, adminDto: AdminTributeDto) {
  // @ts-expect-error Admin-only contributor identity is not part of a public response.
  void publicDto.submitted_name;
  // @ts-expect-error AI review fields are not part of a public response.
  void publicDto.ai_redacted_content;
  void adminDto.submitted_name;
  void adminDto.ai_redacted_content;
  // @ts-expect-error A public response cannot be used as an admin record.
  const full: AdminTributeDto = publicDto;
  return full;
}
