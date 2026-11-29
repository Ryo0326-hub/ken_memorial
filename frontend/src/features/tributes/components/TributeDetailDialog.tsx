import { useEffect, useRef } from "react";
import { X } from "lucide-react";
import { toPostedDateLabel } from "@/lib/formatting";
import { getTributeImageUrl } from "../api";
import { toStickyNoteStyle } from "../noteStyles";
import type { WallTribute } from "../types";

/** Mounted only for the selected long message; the native dialog owns modal behavior. */
export function TributeDetailDialog({ tribute: expandedTribute, onClose }: { tribute: WallTribute; onClose: () => void }) {
  const tributeDialogRef = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const dialog = tributeDialogRef.current;
    if (!dialog) return;
    if (!dialog.open) dialog.showModal();
    return () => { if (dialog.open) dialog.close(); };
  }, []);
  const expandedImageUrl = getTributeImageUrl(expandedTribute);
  return (
    <dialog
      ref={tributeDialogRef}
      className="tribute-detail-dialog"
      aria-label={`Full message from ${expandedTribute.public_author_label}`}
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div className="tribute-detail-dialog__frame">
        <button
          type="button"
          className="tribute-detail-dialog__close"
          onClick={() => onClose()}
          aria-label="Close full message"
        >
          <X aria-hidden="true" />
        </button>
        <article
          className={`tribute-card tribute-card--expanded note-${expandedTribute.sticky_note_color} pen-${expandedTribute.pen_style}`}
          style={toStickyNoteStyle(expandedTribute.sticky_note_color)}
        >
          {expandedTribute.is_featured ? (
            <div className="chip-row">
              <span className="chip feature">Featured</span>
            </div>
          ) : null}
          {expandedImageUrl ? (
            <div className="photo-frame card-photo-frame tribute-card__expanded-photo">
              <img
                src={expandedImageUrl}
                alt="Tribute memory"
                className="framed-photo"
              />
            </div>
          ) : null}
          {expandedTribute.title ? <h3>{expandedTribute.title}</h3> : null}
          <p>{expandedTribute.content}</p>
          <p className="card-meta">- {expandedTribute.public_author_label}</p>
          <p className="posted-date">{toPostedDateLabel(expandedTribute.submitted_at)}</p>
        </article>
      </div>
    </dialog>
  );
}
