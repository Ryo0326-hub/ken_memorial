import { useEffect } from "react";
import { LogOut } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ParticleButton } from "@/components/ui/particle-button";
import { AdminAiPanel } from "@/features/admin/components/AdminAiPanel";
import { ModerationQueue } from "@/features/admin/components/ModerationQueue";
import { ModerationEditor } from "@/features/admin/components/ModerationEditor";
import { useModeration } from "@/features/admin/useModeration";
import type { ModerationFilter } from "@/features/admin/types";

export function AdminDashboardPage({ token, onNavigate, onLogout }: {
  token: string; onNavigate: (path: string) => void; onLogout: () => void;
}) {
  const { page, setPage, hasNext, statusFilter, setStatusFilter, tributes, selectedTribute, selectTribute, patchForm, setPatchForm,
    error, loading, saving, runQuickAction, savePatch, runAiAction } = useModeration(token, onLogout);
  useEffect(() => { if (!token) onNavigate("/admin/login"); }, [token, onNavigate]);
  if (!token) return null;

  return (
    <section className="content-panel reveal admin-panel">
      <div className="section-head admin-head">
        <div>
          <h2>Moderation Dashboard</h2>
          <p>Review pending tributes, moderate content, and control public visibility.</p>
        </div>
        <ParticleButton
          onClick={onLogout}
          type="button"
          variant="soft"
          icon={<LogOut className="particle-button__svg" />}
        >
          Logout
        </ParticleButton>
      </div>

      <div className="filters">
        <label>
          Status
          <select disabled={saving} value={statusFilter} onChange={(event) => setStatusFilter(event.target.value as ModerationFilter)}>
            <option value="pending">Pending</option>
            <option value="approved">Approved</option>
            <option value="rejected">Rejected</option>
            <option value="hidden">Hidden</option>
            <option value="all">All</option>
          </select>
        </label>
        {(page > 1 || hasNext) && (
          <>
            <Button type="button" size="sm" variant="soft" disabled={loading || saving || page === 1}
              onClick={() => setPage(page - 1)}>Previous</Button>
            <span>Page {page}</span>
            <Button type="button" size="sm" variant="soft" disabled={loading || saving || !hasNext}
              onClick={() => setPage(page + 1)}>Next</Button>
          </>
        )}
      </div>

      {loading && <p>Loading moderation queue...</p>}
      {error && <p className="status error">{error}</p>}

      {!loading && (
        <div className="admin-grid">
          <ModerationQueue tributes={tributes} selectedId={selectedTribute?.id} onSelect={selectTribute} />

          {selectedTribute && patchForm && <ModerationEditor selectedTribute={selectedTribute} patchForm={patchForm} setPatchForm={setPatchForm}
            saving={saving} savePatch={savePatch} runQuickAction={runQuickAction} runAiAction={runAiAction} />}
        </div>
      )}
      <AdminAiPanel token={token} onUnauthorized={onLogout} />
    </section>
  );
}
