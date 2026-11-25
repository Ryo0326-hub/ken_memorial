import { ParticleButton } from "@/components/ui/particle-button";
import type { PersonaProfileDto } from "../types";

/** Profile draft controls, including the explicit activation confirmation in the parent panel. */
export function PersonaEditor({ personas, selectedId, setSelectedId, selected, profileJson, setProfileJson,
  changeNote, setChangeNote, saving, saveDraft, createDraft, activate }: {
  personas: PersonaProfileDto[]; selectedId: string; setSelectedId: (id: string) => void;
  selected: PersonaProfileDto | null; profileJson: string; setProfileJson: (value: string) => void;
  changeNote: string; setChangeNote: (value: string) => void; saving: boolean;
  saveDraft: () => Promise<void>; createDraft: () => Promise<void>; activate: (profile: PersonaProfileDto) => void;
}) {
  return (
    <section className="admin-ai-card">
      <div className="admin-ai-card-head"><h3>Ken Profile versions</h3><ParticleButton type="button" size="sm" variant="soft" disabled={saving} onClick={() => void createDraft()}>New draft from selected profile</ParticleButton></div>
      <div className="persona-version-list">
        {personas.map((persona) => (
          <button key={persona.id} type="button" className={selectedId === persona.id ? "selected" : ""} onClick={() => setSelectedId(persona.id)}>
            <strong>v{persona.version}</strong><span className={`persona-status persona-status--${persona.status}`}>{persona.status}</span><small>{persona.change_note}</small>
          </button>
        ))}
      </div>
      {selected ? (
        <div className="persona-editor">
          <label>Change note<input value={changeNote} disabled={selected.status !== "draft"} onChange={(event) => setChangeNote(event.target.value)} /></label>
          <label>Structured Ken Profile JSON<textarea value={profileJson} disabled={selected.status !== "draft"} onChange={(event) => setProfileJson(event.target.value)} spellCheck={false} /></label>
          <div className="cta-row">
            {selected.status === "draft" ? <ParticleButton type="button" disabled={saving} onClick={() => void saveDraft()}>{saving ? "Saving..." : "Save draft"}</ParticleButton> : null}
            {selected.status !== "active" ? <ParticleButton type="button" variant="soft" disabled={saving} onClick={() => activate(selected)}>{selected.status === "archived" ? "Roll back to this version" : "Activate version"}</ParticleButton> : null}
          </div>
          <p className="privacy-caption">Activation is Ryo's approval step. Legacy voice, example-response, and counterexample fields are retained for compatibility but are never sent to answer generation.</p>
        </div>
      ) : null}
    </section>

  );
}
