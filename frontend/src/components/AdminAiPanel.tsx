import { useEffect, useState } from "react";

import { ParticleButton } from "@/components/ui/particle-button";

import { createAdminApi } from "@/features/admin/api";
import type { PersonaProfileDto, FeedbackDto } from "@/features/admin/types";

export function AdminAiPanel({ token, onUnauthorized }: { token: string; onUnauthorized: () => void }) {
  const [personas, setPersonas] = useState<PersonaProfileDto[]>([]);
  const [feedback, setFeedback] = useState<FeedbackDto[]>([]);
  const [selectedId, setSelectedId] = useState("");
  const [profileJson, setProfileJson] = useState("");
  const [changeNote, setChangeNote] = useState("");
  const [error, setError] = useState("");
  const [status, setStatus] = useState("");
  const [saving, setSaving] = useState(false);

  const selected = personas.find((persona) => persona.id === selectedId) ?? null;

  useEffect(() => {
    void loadAll();
  }, [token]);

  useEffect(() => {
    if (!selected) return;
    setProfileJson(JSON.stringify(selected.profile, null, 2));
    setChangeNote(selected.change_note);
  }, [selectedId, personas]);

  const adminApi = createAdminApi(token, onUnauthorized);

  async function loadAll(): Promise<void> {
    try {
      setError("");
      const [loadedPersonas, loadedFeedback] = await Promise.all([
        adminApi.listPersonas(),
        adminApi.listFeedback()
      ]);
      setPersonas(loadedPersonas);
      setFeedback(loadedFeedback);
      setSelectedId((current) => current || loadedPersonas[0]?.id || "");
    } catch (loadError) {
      setError(loadError instanceof Error ? loadError.message : "Unable to load AI controls");
    }
  }

  async function saveDraft(): Promise<void> {
    if (!selected || selected.status !== "draft") return;
    try {
      setSaving(true);
      setError("");
      const profile = JSON.parse(profileJson) as Record<string, unknown>;
      await adminApi.savePersonaDraft(selected.id, { profile, change_note: changeNote });
      setStatus("Draft saved. Public guide behavior has not changed.");
      await loadAll();
    } catch (saveError) {
      setError(saveError instanceof Error ? saveError.message : "Unable to save Ken Profile draft");
    } finally {
      setSaving(false);
    }
  }

  async function createDraft(): Promise<void> {
    if (!selected) return;
    try {
      setError("");
      const created = await adminApi.createPersonaDraft({ profile: selected.profile, change_note: `Draft based on version ${selected.version}` });
      await loadAll();
      setSelectedId(created.id);
      setStatus(`Created draft version ${created.version}.`);
    } catch (createError) {
      setError(createError instanceof Error ? createError.message : "Unable to create draft");
    }
  }

  async function activate(persona: PersonaProfileDto): Promise<void> {
    if (!window.confirm(`Activate Ken Profile version ${persona.version}? This changes public guide behavior.`)) return;
    try {
      await adminApi.activatePersona(persona.id);
      setStatus(`Ken Profile version ${persona.version} is active.`);
      await loadAll();
    } catch (activateError) {
      setError(activateError instanceof Error ? activateError.message : "Request failed");
    }
  }

  async function resolveFeedback(item: FeedbackDto): Promise<void> {
    const notes = window.prompt("Resolution notes (do not paste private user data):", item.resolution_notes ?? "") ?? "";
    try {
      await adminApi.resolveFeedback(item.id, notes || null);
      await loadAll();
    } catch (resolveError) {
      setError(resolveError instanceof Error ? resolveError.message : "Request failed");
    }
  }

  return (
    <div className="admin-ai-workspace">
      <div className="section-head"><div><h2>AI Knowledge Governance</h2><p>Manage versioned Ken Profile drafts and review answer feedback.</p></div></div>
      {error ? <p className="status error">{error}</p> : null}
      {status ? <p className="status success">{status}</p> : null}
      <div className="admin-ai-grid">
        <section className="admin-ai-card">
          <div className="admin-ai-card-head"><h3>Ken Profile versions</h3><ParticleButton type="button" size="sm" variant="soft" onClick={() => void createDraft()}>New draft from selected profile</ParticleButton></div>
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
                {selected.status !== "active" ? <ParticleButton type="button" variant="soft" onClick={() => void activate(selected)}>{selected.status === "archived" ? "Roll back to this version" : "Activate version"}</ParticleButton> : null}
              </div>
              <p className="privacy-caption">Activation is Ryo's approval step. Legacy voice, example-response, and counterexample fields are retained for compatibility but are never sent to answer generation.</p>
            </div>
          ) : null}
        </section>

        <section className="admin-ai-card">
          <h3>Feedback queue</h3>
          <div className="feedback-queue">
            {feedback.map((item) => (
              <article key={item.id} className={item.reviewed_at ? "reviewed" : ""}>
                <div><strong>{item.rating.replace("_", " ")}</strong><span>Profile v{item.persona_version}</span></div>
                {item.comment ? <p>{item.comment}</p> : <p className="privacy-caption">No comment supplied.</p>}
                <small>{new Date(item.created_at).toLocaleString()} · {item.source_tribute_ids.length} sources</small>
                {!item.reviewed_at ? <ParticleButton type="button" size="sm" variant="soft" onClick={() => void resolveFeedback(item)}>Mark reviewed</ParticleButton> : <span className="persona-status persona-status--active">reviewed</span>}
              </article>
            ))}
            {feedback.length === 0 ? <p className="empty">No feedback yet.</p> : null}
          </div>
        </section>
      </div>
    </div>
  );
}
