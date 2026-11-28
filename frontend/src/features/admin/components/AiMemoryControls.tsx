import type { Dispatch, SetStateAction } from "react";
import { ParticleButton } from "@/components/ui/particle-button";
import { toPostedDateLabel } from "@/lib/formatting";
import type { AdminTributeDto, AIConsentBasis } from "@/features/tributes/types";
import type { MemoryAction } from "../types";
import type { AdminPatchForm } from "../moderationForm";

/** Consent/review controls only; the server remains authoritative about eligibility. */
export function AiMemoryControls({ selectedTribute, patchForm, setPatchForm, saving, runAiAction }: {
  selectedTribute: AdminTributeDto; patchForm: AdminPatchForm; setPatchForm: Dispatch<SetStateAction<AdminPatchForm | null>>;
  saving: boolean; runAiAction: (action: MemoryAction) => Promise<void>;
}) {
  return (
    <div className="admin-ai-memory-card">
      <div className="admin-ai-card-head">
        <div>
          <h3>AI Knowledge Use</h3>
          <p>
            For consented tributes, approval also indexes the reviewed text below. Remove
            private details before approving; the public tribute itself is unchanged.
          </p>
        </div>
        <span className={`persona-status persona-status--${patchForm.ai_use_status}`}>
          {patchForm.ai_use_status.replace("_", " ")}
        </span>
      </div>

      <div className="field-grid">
        <label className="checkbox-row admin-checkbox">
          <input
            type="checkbox"
            checked={patchForm.ai_consent}
            onChange={(event) =>
              setPatchForm((prev) => prev ? {
                ...prev,
                ai_consent: event.target.checked,
                ai_consent_basis: event.target.checked ? prev.ai_consent_basis : "",
                ai_use_status: event.target.checked ? "pending_review" : "excluded"
              } : prev)
            }
          />
          Valid AI consent recorded
        </label>
        <label>
          Consent basis
          <select
            value={patchForm.ai_consent_basis}
            disabled={!patchForm.ai_consent}
            onChange={(event) => setPatchForm((prev) => prev ? { ...prev, ai_consent_basis: event.target.value as AIConsentBasis } : prev)}
          >
            <option value="">Select documented basis</option>
            <option value="submitter_opt_in">Submitter opt-in</option>
            <option value="contributor_confirmed">Contributor confirmed later</option>
            <option value="owner_authored">Owner authored / rights holder</option>
          </select>
        </label>
      </div>

      <label>
        Sanitized AI memory text
        <textarea
          value={patchForm.ai_redacted_content}
          maxLength={5000}
          placeholder="Remove contact details, health information, allegations, and private third-party details before inclusion."
          onChange={(event) => setPatchForm((prev) => prev ? { ...prev, ai_redacted_content: event.target.value } : prev)}
        />
      </label>
      <p className="privacy-caption">
        Consent policy: {selectedTribute.ai_consent_policy_version ?? "not recorded"} · Indexed: {selectedTribute.ai_indexed_at ? toPostedDateLabel(selectedTribute.ai_indexed_at) : "not indexed"}
      </p>
      {selectedTribute.ai_index_error ? <p className="status error">Indexing error: {selectedTribute.ai_index_error}</p> : null}
      <div className="cta-row">
        <ParticleButton type="button" size="sm" onClick={() => void runAiAction("ai-include")} disabled={saving || !patchForm.ai_consent || !patchForm.ai_redacted_content.trim()}>Include & index</ParticleButton>
        <ParticleButton type="button" size="sm" variant="soft" onClick={() => void runAiAction("ai-exclude")} disabled={saving}>Exclude & delete chunks</ParticleButton>
        <ParticleButton type="button" size="sm" variant="soft" onClick={() => void runAiAction("ai-reindex")} disabled={saving || selectedTribute.ai_use_status === "excluded" || !patchForm.ai_consent || !patchForm.ai_redacted_content.trim()}>Retry indexing</ParticleButton>
      </div>
    </div>

  );
}
