import { useState } from "react";
import { Button } from "@/components/ui/button";
import { TributeFilter } from "./TributeFilter";
import { PhotoViewer } from "./PhotoViewer";
import { TributeGrid } from "./TributeGrid";
import type { WallTribute } from "../types";
import { LOADING_TRIBUTE_PLACEHOLDERS, toStickyNoteStyle } from "../noteStyles";
import { useTributes } from "../useTributes";
import { TributeCard } from "./TributeCard";
import { TributeDetailDialog } from "./TributeDetailDialog";

/** Keep the underlying wall mounted while reading a message or inspecting a photo. */
export function TributeWall() {
  const { tributes, loading, error, anonymous, setAnonymous, hasMore, loadMore } = useTributes();
  const [lightboxImage, setLightboxImage] = useState<string | null>(null);
  const [expandedTribute, setExpandedTribute] = useState<WallTribute | null>(null);

  return (
    <section className="content-panel reveal">
      <div className="tribute-wall-toolbar">
        <div className="section-head">
          <h2 className="tribute-wall-title">Tribute Wall</h2>
        </div>

        <TributeFilter value={anonymous} onChange={setAnonymous} />
      </div>

      {loading && tributes.length === 0 && <span className="sr-only" role="status">Loading tributes</span>}
      {!loading && !error && tributes.length === 0 && (
        <p className="empty">No approved tributes match this filter yet.</p>
      )}

      <TributeGrid>
        {loading && tributes.length === 0 ? (
          LOADING_TRIBUTE_PLACEHOLDERS.map((noteTone, index) => (
            <article
              aria-hidden="true"
              className={`tribute-card loading-tribute-card note-${noteTone} pen-classic`}
              key={`loading-tribute-${noteTone}-${index}`}
              style={toStickyNoteStyle(noteTone)}
            >
              <svg viewBox="0 0 200 100" aria-hidden="true">
                <path className="loading-note-line" pathLength="1"
                  d="M4 12q14-12 22-5t32 0m-54 29q14-7 35-2t48-2 53 1 52-1M4 60q23-8 45-3t40-1 57 2M125 88q14-9 25-3t40-2" />
              </svg>
            </article>
          ))
        ) : (
          tributes.map(tribute => <TributeCard key={tribute.id} tribute={tribute} onExpand={setExpandedTribute} onImage={setLightboxImage} />)
        )}
      </TributeGrid>

      {error && <p className="status error" role="alert">{error}</p>}
      {(hasMore || error) && (
        <div className="cta-row">
          <Button type="button" variant="soft" disabled={loading} onClick={loadMore}>
            {loading ? "Loading tributes…" : error ? "Try again" : "Load more tributes"}
          </Button>
        </div>
      )}

      {expandedTribute && (
        <TributeDetailDialog tribute={expandedTribute} onImage={setLightboxImage} onClose={() => setExpandedTribute(null)} />
      )}
      {lightboxImage && <PhotoViewer url={lightboxImage} onClose={() => setLightboxImage(null)} />}
    </section>
  );
}
