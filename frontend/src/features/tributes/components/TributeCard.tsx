import { toPostedDateLabel } from "@/lib/formatting";
import { getTributeImageUrl } from "../api";
import { toStickyNoteStyle } from "../noteStyles";
import type { WallTribute } from "../types";

function toExcerpt(content: string, max = 180): string {
  if (content.length <= max) {
    return content;
  }
  return `${content.slice(0, max).trim()}...`;
}

/** Render the existing message-card projection for every canonical tribute type. */
export function TributeCard({ tribute, onExpand, onImage }: {
  tribute: WallTribute;
  onExpand: (tribute: WallTribute) => void;
  onImage: (url: string) => void;
}) {
  const noteTone = tribute.sticky_note_color;
  const imageUrl = getTributeImageUrl(tribute);
  const isTruncated = tribute.content.length > 180;
  return (
    <article
      className={`tribute-card note-${noteTone} pen-${tribute.pen_style}${imageUrl ? " note-double-row" : ""}${isTruncated ? " tribute-card--expandable" : ""}`}
      style={toStickyNoteStyle(tribute.sticky_note_color)}
    >
      {isTruncated ? (
        <button
          type="button"
          className="tribute-card__open"
          onClick={() => onExpand(tribute)}
          aria-label={`Read the full message from ${tribute.public_author_label}`}
        >
          {tribute.is_featured ? (
            <div className="chip-row">
              <span className="chip feature">Featured</span>
            </div>
          ) : null}
          {imageUrl ? (
            <span className="photo-frame card-photo-frame tribute-card__preview-photo">
              <img
                src={imageUrl}
                alt="Tribute memory"
                className="framed-photo"
                loading="lazy"
                decoding="async"
              />
            </span>
          ) : null}
          {tribute.title ? <h3>{tribute.title}</h3> : null}
          <p>{toExcerpt(tribute.content)}</p>
          <p className="card-meta">- {tribute.public_author_label}</p>
          <p className="posted-date">{toPostedDateLabel(tribute.submitted_at)}</p>
          <span className="tribute-card__read-more">Read full message</span>
        </button>
      ) : (
        <>
          {tribute.is_featured ? (
            <div className="chip-row">
              <span className="chip feature">Featured</span>
            </div>
          ) : null}
          {imageUrl ? (
            <button
              type="button"
              className="photo-frame card-photo-frame"
              onClick={() => onImage(imageUrl)}
              aria-label="Open tribute image"
            >
              <img
                src={imageUrl}
                alt="Tribute memory"
                className="framed-photo"
                loading="lazy"
                decoding="async"
              />
            </button>
          ) : null}
          {tribute.title ? <h3>{tribute.title}</h3> : null}
          <p>{tribute.content}</p>
          <p className="card-meta">- {tribute.public_author_label}</p>
          <p className="posted-date">{toPostedDateLabel(tribute.submitted_at)}</p>
        </>
      )}
    </article>
  );
}
