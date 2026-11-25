import { useState } from "react";
import { type AuthorFilter } from "../api";
import type { WallTribute } from "../types";
import { LOADING_TRIBUTE_PLACEHOLDERS, toStickyNoteStyle } from "../noteStyles";
import { useTributes } from "../useTributes";
import { TributeCard } from "./TributeCard";
import { TributeDetailDialog } from "./TributeDetailDialog";

export function TributeWall() {
  const [anonymous, setAnonymous] = useState<AuthorFilter>("all");
  const { tributes, loading, error } = useTributes(anonymous);
  const [lightboxImage, setLightboxImage] = useState<string | null>(null);
  const [expandedTribute, setExpandedTribute] = useState<WallTribute | null>(null);

  return (
    <section className="content-panel reveal">
      <div className="tribute-wall-toolbar">
        <div className="section-head">
          <h2 className="tribute-wall-title">Tribute Wall</h2>
        </div>

        <div className="filters tribute-wall-filter">
          <select
            aria-label="Filter tributes by author visibility"
            value={anonymous}
            onChange={(event) => setAnonymous(event.target.value as AuthorFilter)}
          >
            <option value="all">All</option>
            <option value="false">Named</option>
            <option value="true">Anonymous</option>
          </select>
        </div>
      </div>

      {loading && (
        <div className="tribute-loading" role="status" aria-live="polite">
          <span>Loading tributes</span>
          <span className="loading-dots" aria-hidden="true">
            <span>.</span>
            <span>.</span>
            <span>.</span>
          </span>
        </div>
      )}
      {error && <p className="status error">{error}</p>}
      {!loading && tributes.length === 0 && (
        <p className="empty">No approved tributes match this filter yet.</p>
      )}

      <div className="tribute-grid">
        {loading ? (
          LOADING_TRIBUTE_PLACEHOLDERS.map((noteTone, index) => (
            <article
              aria-hidden="true"
              className={`tribute-card loading-tribute-card note-${noteTone} pen-classic`}
              key={`loading-tribute-${noteTone}-${index}`}
              style={toStickyNoteStyle(noteTone)}
            >
              <div className="loading-note-lines">
                <span className="loading-note-line loading-note-line--title" />
                <span className="loading-note-line" />
                <span className="loading-note-line loading-note-line--short" />
                <span className="loading-note-line loading-note-line--meta" />
              </div>
            </article>
          ))
        ) : (
          tributes.map(tribute => <TributeCard key={tribute.id} tribute={tribute} onExpand={setExpandedTribute} onImage={setLightboxImage} />)
        )}
      </div>

      {expandedTribute ? <TributeDetailDialog tribute={expandedTribute} onClose={() => setExpandedTribute(null)} /> : null}

      {lightboxImage && (
        <div className="lightbox-backdrop" role="presentation" onClick={() => setLightboxImage(null)}>
          <button
            type="button"
            className="lightbox-card"
            aria-label="Close image viewer"
            onClick={() => setLightboxImage(null)}
          >
            <img src={lightboxImage} alt="Tribute memory full view" className="lightbox-image" />
          </button>
        </div>
      )}
    </section>
  );
}
