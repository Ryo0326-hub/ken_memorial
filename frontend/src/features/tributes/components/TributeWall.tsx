import { useState } from "react";
import { Button } from "@/components/ui/button";
import { TributeFilter } from "./TributeFilter";
import { PhotoViewer } from "./PhotoViewer";
import { TributeGrid } from "./TributeGrid";
import type { WallTribute } from "../types";
import { LOADING_TRIBUTE_PLACEHOLDERS } from "../noteStyles";
import { LoadingNote } from "./LoadingNote";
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

      {loading && <span className="sr-only" role="status">{tributes === null ? "Loading tributes" : "Updating tributes"}</span>}
      {tributes?.length === 0 && (
        <p className="empty">No approved tributes match this filter yet.</p>
      )}

      <TributeGrid busy={loading} tributes={tributes}>
        {loading && tributes === null ? (
          LOADING_TRIBUTE_PLACEHOLDERS.map((tone, index) => (
            <LoadingNote key={index} tone={tone} index={index} />
          ))
        ) : (
          tributes?.map(tribute => <TributeCard key={tribute.id} tribute={tribute} onExpand={setExpandedTribute} onImage={setLightboxImage} />)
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
