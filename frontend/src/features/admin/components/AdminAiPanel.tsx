import { useAdminGovernance } from "../useAdminGovernance";
import { PersonaEditor } from "./PersonaEditor";
import { FeedbackQueue } from "./FeedbackQueue";
import type { PersonaProfileDto, FeedbackDto } from "../types";

export function AdminAiPanel({ token, onUnauthorized }: { token: string; onUnauthorized: () => void }) {
  const state = useAdminGovernance(token, onUnauthorized);
  function activate(persona: PersonaProfileDto) {
    if (window.confirm(`Activate Ken Profile version ${persona.version}? This changes public guide behavior.`)) void state.activate(persona);
  }
  function resolveFeedback(item: FeedbackDto) {
    const notes = window.prompt("Resolution notes (do not paste private user data):", item.resolution_notes ?? "") ?? "";
    void state.resolveFeedback(item, notes || null);
  }
  return (
    <div className="admin-ai-workspace">
      <div className="section-head"><div><h2>AI Knowledge Governance</h2><p>Manage versioned Ken Profile drafts and review answer feedback.</p></div></div>
      {state.error ? <p className="status error">{state.error}</p> : null}
      {state.status ? <p className="status success">{state.status}</p> : null}
      <div className="admin-ai-grid">
        <PersonaEditor personas={state.personas} selectedId={state.selectedId} setSelectedId={state.setSelectedId} selected={state.selected}
          profileJson={state.profileJson} setProfileJson={state.setProfileJson} changeNote={state.changeNote} setChangeNote={state.setChangeNote}
          saving={state.saving} saveDraft={state.saveDraft} createDraft={state.createDraft} activate={activate} />
        <FeedbackQueue feedback={state.feedback} saving={state.saving} resolveFeedback={resolveFeedback} />
      </div>
    </div>
  );
}
