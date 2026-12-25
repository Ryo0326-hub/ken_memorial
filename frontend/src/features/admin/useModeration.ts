import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { AdminTributeDto } from "@/features/tributes/types";
import { createAdminApi, MODERATION_PAGE_SIZE } from "./api";
import { makePatchForm, toModerationPatch, type AdminPatchForm } from "./moderationForm";
import type { MemoryAction, ModerationAction, ModerationFilter } from "./types";

/** Own the queue, its draft and commands. Refresh the current filter after a write. */
export function useModeration(token: string, onUnauthorized: () => void) {
  const api = useMemo(() => createAdminApi(token, onUnauthorized), [token, onUnauthorized]);
  const [statusFilter, setFilter] = useState<ModerationFilter>("pending");
  const filter = useRef<ModerationFilter>("pending");
  const [page, setPage] = useState(1);
  const [tributes, setTributes] = useState<AdminTributeDto[]>([]);
  const [selectedTribute, setSelectedTribute] = useState<AdminTributeDto | null>(null);
  const [patchForm, setPatchForm] = useState<AdminPatchForm | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const active = useRef(false);
  const query = useRef<AbortController | null>(null);
  const command = useRef(false);
  const selectedId = useRef<string | null>(null);

  const selectTribute = useCallback((tribute: AdminTributeDto | null) => {
    selectedId.current = tribute?.id ?? null;
    setSelectedTribute(tribute);
    setPatchForm(tribute ? makePatchForm(tribute) : null);
  }, []);

  const load = useCallback(async (status: ModerationFilter) => {
    if (!token || !active.current) return;
    query.current?.abort();
    const controller = new AbortController();
    query.current = controller;
    setLoading(true);
    setError("");
    try {
      const data = await api.listTributes(status, controller.signal, page);
      if (controller.signal.aborted) return;
      setTributes(data);
      selectTribute(data[0] ?? null);
    } catch (failure) {
      if (!controller.signal.aborted) {
        setTributes([]);
        selectTribute(null);
        setError(failure instanceof Error ? failure.message : "Unexpected error");
      }
    } finally {
      if (!controller.signal.aborted) setLoading(false);
      if (query.current === controller) query.current = null;
    }
  }, [api, token, selectTribute, page]);

  useEffect(() => {
    active.current = true;
    return () => { active.current = false; query.current?.abort(); };
  }, []);
  useEffect(() => {
    void load(statusFilter);
    return () => query.current?.abort();
  }, [load, statusFilter]);

  function setStatusFilter(status: ModerationFilter) {
    if (status === filter.current) return;
    filter.current = status;
    query.current?.abort();
    setPage(1);
    setFilter(status);
  }

  async function runCommand(operation: () => Promise<unknown>) {
    if (command.current || !active.current) return;
    command.current = true;
    setSaving(true);
    setError("");
    try {
      await operation();
      if (active.current) await load(filter.current);
    } catch (failure) {
      if (active.current) setError(failure instanceof Error ? failure.message : "Unexpected error");
    } finally {
      command.current = false;
      if (active.current) setSaving(false);
    }
  }

  function runQuickAction(id: string, action: ModerationAction) {
    return runCommand(() => api.moderateTribute(id, action));
  }
  async function savePatch() {
    if (!selectedTribute || !patchForm) return;
    const patch = toModerationPatch(patchForm, selectedTribute);
    if (Object.keys(patch).length === 0) return;
    await runCommand(async () => {
      const updated = await api.patchTribute(selectedTribute.id, patch);
      // Refresh below owns the selection; retain returned data if the current query fails.
      if (active.current && filter.current === statusFilter && selectedId.current === updated.id) {
        selectTribute(updated);
      }
    });
  }
  async function runAiAction(action: MemoryAction) {
    if (!selectedTribute || !patchForm) return;
    await runCommand(() => api.updateMemory(selectedTribute.id, action, patchForm.ai_redacted_content));
  }

  return { page, setPage, hasNext: tributes.length === MODERATION_PAGE_SIZE,
    statusFilter, setStatusFilter, tributes, selectedTribute, selectTribute, patchForm, setPatchForm,
    error, loading, saving, runQuickAction, savePatch, runAiAction };
}
