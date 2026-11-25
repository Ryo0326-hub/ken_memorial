import type { Dispatch, SetStateAction } from "react";
import { Ban, Check, EyeOff, Send } from "lucide-react";
import { ParticleButton } from "@/components/ui/particle-button";
import type { AdminTributeDto, TributeStatus, Visibility } from "@/features/tributes/types";
import type { ModerationAction, MemoryAction } from "../types";
import type { AdminPatchForm } from "../moderationForm";
import { AiMemoryControls } from "./AiMemoryControls";

/** Renders the selected record's draft; mutations are owned by the moderation hook. */
export function ModerationEditor({ selectedTribute, patchForm, setPatchForm, saving, savePatch, runQuickAction, runAiAction }: {
  selectedTribute: AdminTributeDto; patchForm: AdminPatchForm; setPatchForm: Dispatch<SetStateAction<AdminPatchForm | null>>;
  saving: boolean; savePatch: () => Promise<void>; runQuickAction: (id: string, action: ModerationAction) => Promise<void>;
  runAiAction: (action: MemoryAction) => Promise<void>;
}) {
  return (
    <div className="admin-detail">
      <h3>Moderate Tribute</h3>
      <p className="card-meta">ID: {selectedTribute.id}</p>

      <div className="field-grid">
        <label>
          Title
          <input
            value={patchForm.title}
            onChange={(event) =>
              setPatchForm((prev) => (prev ? { ...prev, title: event.target.value } : prev))
            }
          />
        </label>

        <label>
          Relationship To Ken
          <input
            value={patchForm.relationship_to_ken}
            onChange={(event) =>
              setPatchForm((prev) =>
                prev ? { ...prev, relationship_to_ken: event.target.value } : prev
              )
            }
          />
        </label>

        <label>
          Year Tag
          <input
            type="number"
            value={patchForm.year_tag}
            onChange={(event) =>
              setPatchForm((prev) => (prev ? { ...prev, year_tag: event.target.value } : prev))
            }
            min={2000}
            max={2100}
          />
        </label>

        <label>
          Occasion Date
          <input
            type="date"
            value={patchForm.occasion_date}
            onChange={(event) =>
              setPatchForm((prev) =>
                prev ? { ...prev, occasion_date: event.target.value } : prev
              )
            }
          />
        </label>

        <label>
          Visibility
          <select
            value={patchForm.visibility}
            onChange={(event) =>
              setPatchForm((prev) =>
                prev ? { ...prev, visibility: event.target.value as Visibility } : prev
              )
            }
          >
            <option value="public">Public</option>
            <option value="private">Private</option>
          </select>
        </label>

        <label>
          Moderation Status
          <select
            value={patchForm.moderation_status}
            onChange={(event) =>
              setPatchForm((prev) =>
                prev
                  ? { ...prev, moderation_status: event.target.value as TributeStatus }
                  : prev
              )
            }
          >
            <option value="pending">Pending</option>
            <option value="approved">Approved</option>
            <option value="rejected">Rejected</option>
            <option value="hidden">Hidden</option>
          </select>
        </label>

        <label className="checkbox-row admin-checkbox">
          <input
            type="checkbox"
            checked={patchForm.featured}
            onChange={(event) =>
              setPatchForm((prev) => (prev ? { ...prev, featured: event.target.checked } : prev))
            }
          />
          Featured
        </label>
      </div>

      <label>
        Content
        <textarea
          value={patchForm.content}
          onChange={(event) =>
            setPatchForm((prev) => (prev ? { ...prev, content: event.target.value } : prev))
          }
        />
      </label>

      {patchForm.image_data_url ? (
        <div className="photo-upload-preview">
          <button
            type="button"
            className="photo-frame submit-photo-frame"
            onClick={() => window.open(patchForm.image_data_url ?? "", "_blank", "noopener,noreferrer")}
            aria-label="Open tribute image"
          >
            <img src={patchForm.image_data_url} alt="Tribute attachment" className="framed-photo" />
          </button>
          <div className="upload-meta">
            <p>Attached tribute image</p>
            <ParticleButton
              type="button"
              variant="soft"
              size="sm"
              className="action-button photo-upload-button"
              showIcon={false}
              onClick={() =>
                setPatchForm((prev) => prev ? {
                  ...prev,
                  image_data_url: null,
                  decorations: prev.decorations.filter((item) => item.asset !== "photo")
                } : prev)
              }
            >
              Remove Image
            </ParticleButton>
          </div>
        </div>
      ) : null}

      <AiMemoryControls selectedTribute={selectedTribute} patchForm={patchForm} setPatchForm={setPatchForm} saving={saving} runAiAction={runAiAction} />

      <label>
        Moderation Notes
        <textarea
          value={patchForm.moderation_notes}
          onChange={(event) =>
            setPatchForm((prev) =>
              prev ? { ...prev, moderation_notes: event.target.value } : prev
            )
          }
        />
      </label>

      <div className="cta-row">
        <ParticleButton
          onClick={() => void savePatch()}
          disabled={saving}
          variant="default"
          icon={<Send className="particle-button__svg" />}
        >
          {saving ? "Saving..." : "Save Changes"}
        </ParticleButton>
        <ParticleButton
          type="button"
          variant="soft"
          icon={<Check className="particle-button__svg" />}
          disabled={saving}
          onClick={() => void runQuickAction(selectedTribute.id, "approve")}
        >
          Approve
        </ParticleButton>
        <ParticleButton
          type="button"
          variant="soft"
          icon={<Ban className="particle-button__svg" />}
          disabled={saving}
          onClick={() => void runQuickAction(selectedTribute.id, "reject")}
        >
          Reject
        </ParticleButton>
        <ParticleButton
          type="button"
          variant="soft"
          icon={<EyeOff className="particle-button__svg" />}
          disabled={saving}
          onClick={() => void runQuickAction(selectedTribute.id, "hide")}
        >
          Hide
        </ParticleButton>
      </div>
    </div>
  );
}
