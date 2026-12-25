import { useRef, type Touch } from "react";
import { X } from "lucide-react";
import { isDismissSwipe, useReadingDialog } from "../useReadingDialog";
import type { WallTribute } from "../types";
import { TributeCard } from "./TributeCard";

/** Swiping from the top dismisses the paper. Scrolling through long messages stays native. */
export function TributeDetailDialog({ tribute, onClose, onImage }: {
  tribute: WallTribute; onClose: () => void; onImage: (url: string) => void;
}) {
  const ref = useReadingDialog();
  const start = useRef<Touch | null>(null);
  return (
    <dialog ref={ref} className="tribute-detail-dialog" aria-label={"Full message from " + tribute.public_author_label}
      onCancel={event => { event.preventDefault(); onClose(); }}
      onClick={event => { if (event.target === event.currentTarget) onClose(); }}
      onTouchStart={event => {
        start.current = event.currentTarget.scrollTop <= 0 && event.touches.length === 1 ? event.touches[0] : null;
      }}
      onTouchEnd={event => {
        const from = start.current;
        start.current = null;
        const to = event.changedTouches[0];
        if (from && to && isDismissSwipe(to.clientX - from.clientX, to.clientY - from.clientY)) onClose();
      }}>
      <div className="reading-toolbar">
        <button type="button" onClick={onClose} aria-label="Close full message"><X aria-hidden="true" /></button>
      </div>
      <TributeCard tribute={tribute} onImage={onImage} />
    </dialog>
  );
}
