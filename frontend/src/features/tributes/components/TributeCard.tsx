import { toPostedDateLabel } from "@/lib/formatting";
import { getTributeImageUrl } from "../api";
import { toStickyNoteStyle } from "../noteStyles";
import type { WallTribute } from "../types";

type NoteProps = { tribute: WallTribute; onImage: (url: string) => void; onExpand?: (tribute: WallTribute) => void };

/** Stable attachment and tilt keep a note recognizable after filtering. */
function placement(id: string) {
  let seed = 0;
  for (const character of id) seed = (seed * 31 + character.charCodeAt(0)) >>> 0;
  return ["pin-left", "tape-right", "tape-left", "pin-right"][seed % 4];
}

/** Count code points so supplementary characters cannot be split across a preview boundary. */
function toExcerpt(content: string, limit = 180) {
  if (content.length <= limit) return content;
  const characters = Array.from(content);
  return characters.length > limit ? characters.slice(0, limit).join("").trimEnd() + "…" : content;
}

/** Reuse one paper surface for excerpts and full messages, with separate photo and reading targets. */
export function TributeCard({ tribute, onExpand, onImage }: NoteProps) {
  const { content, public_author_label: author, sticky_note_color: color, pen_style: pen } = tribute;
  const image = getTributeImageUrl(tribute);
  const excerpt = onExpand ? toExcerpt(content) : content;
  return (
    <article className={"tribute-card note-" + color + " pen-" + pen} style={toStickyNoteStyle(color)}
      data-attachment={onExpand && placement(tribute.id)}>
      <div className="note-sheet folded-paper">
        {onExpand && (
          <button type="button" className="tribute-card__open" onClick={() => onExpand(tribute)}
            aria-label={"Read the full message from " + author} aria-haspopup="dialog" />
        )}
        {tribute.is_featured && <span className="chip feature">Featured</span>}
        {image && (
          <button className="photo-frame card-photo-frame" type="button" onClick={() => onImage(image)}
            aria-haspopup="dialog" aria-label="Open tribute image">
            <img src={image} alt="Tribute memory" className="framed-photo"
              loading={onExpand ? "lazy" : "eager"} decoding="async" />
          </button>
        )}
        {tribute.title && <h3>{tribute.title}</h3>}
        <p className="note-body">{excerpt}</p>
        <p className="card-meta">- {author}</p>
        <time className="posted-date" dateTime={tribute.submitted_at}>{toPostedDateLabel(tribute.submitted_at)}</time>
      </div>
    </article>
  );
}
