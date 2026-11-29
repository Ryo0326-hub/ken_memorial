import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createAdminApi } from "./api";
import type { FeedbackDto, PersonaProfileDto } from "./types";

/** Keep profile editing and feedback review separate from the moderation queue. */
export function useAdminGovernance(token: string, onUnauthorized: () => void) {
  const api = useMemo(() => createAdminApi(token, onUnauthorized), [token, onUnauthorized]);
  const [personas, setPersonas] = useState<PersonaProfileDto[]>([]);
  const [feedback, setFeedback] = useState<FeedbackDto[]>([]);
  const [selectedId, setSelectedId] = useState("");
  const [profileJson, setProfileJson] = useState("");
  const [changeNote, setChangeNote] = useState("");
  const [error, setError] = useState("");
  const [status, setStatus] = useState("");
  const [saving, setSaving] = useState(false);
  const mounted = useRef(false);
  const query = useRef<AbortController | null>(null);
  const command = useRef(false);
  const selected = personas.find(persona => persona.id === selectedId) ?? null;

  const loadAll = useCallback(async () => {
    if (!mounted.current) return;
    query.current?.abort();
    const controller = new AbortController();
    query.current = controller;
    setError("");
    try {
      const [profiles, queue] = await Promise.all([
        api.listPersonas(controller.signal), api.listFeedback(controller.signal),
      ]);
      if (controller.signal.aborted) return;
      setPersonas(profiles);
      setFeedback(queue);
      setSelectedId(current => current || profiles[0]?.id || "");
    } catch (failure) {
      if (!controller.signal.aborted) {
        setError(failure instanceof Error ? failure.message : "Unable to load AI controls");
        // Promise.all rejects before its sibling settles. Retire both requests now.
        controller.abort();
      }
    } finally {
      if (query.current === controller) query.current = null;
    }
  }, [api]);

  useEffect(() => {
    mounted.current = true;
    void loadAll();
    return () => { mounted.current = false; query.current?.abort(); };
  }, [loadAll]);
  useEffect(() => {
    if (!selected) return;
    setProfileJson(JSON.stringify(selected.profile, null, 2));
    setChangeNote(selected.change_note);
  }, [selected]);

  async function runCommand(operation: () => Promise<void>, fallback: string) {
    if (command.current || !mounted.current) return;
    command.current = true;
    setSaving(true);
    setError("");
    try { await operation(); }
    catch (failure) { if (mounted.current) setError(failure instanceof Error ? failure.message : fallback); }
    finally {
      command.current = false;
      if (mounted.current) setSaving(false);
    }
  }

  async function saveDraft() {
    if (!selected || selected.status !== "draft") return;
    await runCommand(async () => {
      const profile = JSON.parse(profileJson) as Record<string, unknown>;
      await api.savePersonaDraft(selected.id, { profile, change_note: changeNote });
      if (!mounted.current) return;
      setStatus("Draft saved. Public guide behavior has not changed.");
      await loadAll();
    }, "Unable to save Ken Profile draft");
  }
  async function createDraft() {
    if (!selected) return;
    await runCommand(async () => {
      const created = await api.createPersonaDraft({ profile: selected.profile, change_note: `Draft based on version ${selected.version}` });
      if (!mounted.current) return;
      await loadAll();
      if (!mounted.current) return;
      setSelectedId(created.id);
      setStatus(`Created draft version ${created.version}.`);
    }, "Unable to create draft");
  }
  async function activate(persona: PersonaProfileDto) {
    await runCommand(async () => {
      await api.activatePersona(persona.id);
      if (!mounted.current) return;
      setStatus(`Ken Profile version ${persona.version} is active.`);
      await loadAll();
    }, "Request failed");
  }
  async function resolveFeedback(item: FeedbackDto, notes: string | null) {
    await runCommand(async () => {
      await api.resolveFeedback(item.id, notes);
      if (mounted.current) await loadAll();
    }, "Request failed");
  }

  return { personas, feedback, selectedId, setSelectedId, profileJson, setProfileJson, changeNote, setChangeNote,
    error, status, saving, selected, saveDraft, createDraft, activate, resolveFeedback };
}
