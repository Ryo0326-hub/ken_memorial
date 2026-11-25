import type { AdminTributeDto } from "@/features/tributes/types";

export function ModerationQueue({ tributes, selectedId, onSelect }: {
  tributes: AdminTributeDto[]; selectedId: string | undefined; onSelect: (tribute: AdminTributeDto) => void;
}) {
  return (
    <div className="admin-list">
      {tributes.map((tribute) => (
        <button
          key={tribute.id}
          type="button"
          className={selectedId === tribute.id ? "admin-item selected" : "admin-item"}
          onClick={() => onSelect(tribute)}
        >
          <strong>{tribute.title || "Untitled Message"}</strong>
          <span>{tribute.public_author_label}</span>
          <span>Status: {tribute.status}</span>
        </button>
      ))}
      {tributes.length === 0 && <p className="empty">No tributes found for this status.</p>}
    </div>

  );
}
